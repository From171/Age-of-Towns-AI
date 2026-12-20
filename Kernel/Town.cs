namespace TownAI;

public record Report(int Month, Orders Orders, Population.Census Before, Population.Changes Changes,
                     Market.Sector[] Sectors, Inventory.Account Account, int HungerDeaths,
                     Population.Census After, int[] Ages, Government Government, Contract[] Contracts,
                     Welfare Well, Exchange.Settlement Current, LandReport Land, WorldReport World,Development Development)
{
    public bool Supplied => Account.Goods.All(f => f.Lack == 0);
}

// 玩家和 AI 共用城镇结算规则。预演在请求独有的世界副本上结算，刷新不改变进度。
public sealed class Town(int seed, Place place,int zone)
{
    Council council = new();
    public int[] Ages => population.Ages();
    Population population = new(zone);
    Land land = new(seed,place.Side,zone);
    Market.Sector[]? previous;
    Government? government;
    public TownMap Map=>land.Snapshot(previous??throw new InvalidOperationException());
    Inventory inventory = new(place.Initial);
    int[] prices = new int[Market.Count];
    int shortagePenalty,comfort;
    public const int Limit = 1200;

    // 月初快照。报价、上月行业和政令在新月份整组替换，其余可变状态独立复制。
    internal Town Fork()
    {
        var copy=(Town)MemberwiseClone();
        copy.council=council.Fork();
        copy.population=population.Fork();
        copy.land=land.Fork();
        copy.inventory=inventory.Fork();
        return copy;
    }

    public record Opening(Orders Orders, Government Council, Population.Census Before, LandReport Land,
                          Welfare Well, Market.Sector[] Sectors, Exchange.Counter Counter);

    public int Capacity(bool water)=>land.Capacity(water?12:11);
    public Orders Govern(int month)=>Governor.Policy(month,inventory,population.Count().Total,government);
    public Opening Plan(int month,Opening opening)
    {
        var orders=opening.Orders with {
            Deals=opening.Counter.Decisions.ToArray(),
            Builds=Governor.Plan(month,land,opening,previous,zone)
        };
        orders.Validate(autonomous:true);
        return opening with {Orders=orders};
    }

    public Opening Open(int month, Orders orders,int[] arrived,int[] transit)
    {
        orders.Validate();
        var government=council.Decide(month,orders);
        var before=population.Count();
        var district=land.Begin(month,before.Total,orders.Builds??[]);
        district=district with { Productivity=district.Productivity.Select((p,i)=>
            i==1 && district.Resources.Iron==0 || i==6 && district.Resources.Coal==0 ? 0 : p*place.Yields[i]/100).ToArray() };
        var well=Welfare.Measure(government,Ages,shortagePenalty,inventory.WarehouseStock.Gold,
                                 district.Housing,before.UnemploymentRate);
        var monthly=Market.Monthly(before.Total,before.Working,well.ToolLife,comfort);
        // 不产本地原料的城镇需覆盖跨区运输、装卸和补货等待。
        var target=monthly.Select((n,i)=>Math.Max(1,(district.Productivity[i]==0 || i==2 && district.Resources.MonthlyGrowth(government.Active(16))<n?4:2)*n)).ToArray();
        var stock=inventory.WarehouseStock.Items.Select((v,i)=>v+arrived[i]).ToArray();
        prices=Market.Quote(stock,target,prices,place.Yields);
        var sectors=Market.Evaluate(prices,government,well,district.Productivity,stock,monthly);
        return new(orders,government,before,district,well,sectors,
            new(stock,inventory,monthly,target,sectors,before.Total>0,arrived,transit,place.Yields));
    }

    public Report Close(int month, Opening start, Exchange.Settlement settlement, WorldReport world)
    {
        var (orders,government,before,district,well,sectors,_)=start;
        if(district.Started.Length==0 && orders.Builds?.Length>0)
            district=district with {Started=land.Start(month,orders.Builds)};
        var market=Land.Pay(settlement,district);
        this.government=government;
        previous=sectors;
        var rng = new Random(unchecked(seed + 1000003 * month));
        var changes = population.Advance(rng,sectors.Select(s=>s.Profit).ToArray(),
                                         government.Active(5),well.ExpectedBirths,district.Jobs);
        var current = population.Count();
        var inputs = Market.Produce(sectors,current.Jobs,market.Stock,start.Counter.Monthly,well,district.Resources,government.Active(17));
        land.Harvest(sectors,government.Active(16));
        var account = inventory.Close(current.Total,sectors,inputs,market,government,district,comfort);
        var food = account.Goods[0];
        shortagePenalty = food.Lack*40/Math.Max(1,food.Need) +
                          account.Goods.Skip(1).Count(x=>x.Lack>0)*4;
        int deaths = population.Hunger(food.Lack);
        var development=Development.Assess(government,well,population.Count(),account,sectors,district);
        population.SettleFamilies(development,month);
        comfort=development.Comfort;
        return new(month,orders,before,changes,sectors,account,deaths,population.Count(),
                   Ages,government,market.Contracts,well,market,district,world,development);
    }
}

public record Simulation(Orders[] History, Orders Draft, int Seed = 171, bool Watch=false)
{
    public record Result(List<Report> Ledger, Report? Preview, int[] InitialAges, double[] MortalityRates,
                         ProgramRule[] Rules, Summary[] Years, Summary? Lifetime, TownMap Map, int KgPerHungerDeath, TownMap[] Others,Transport.Network Network,Dictionary<int,Market.Recipe> Recipes,decimal[] UnitOutput,int[] BasePrice,int Limit);
    internal void Validate()
    {
        if (History == null || Draft == null || History.Length > Town.Limit)
            throw new ArgumentException("存档无效或已超出 100 年。");
        if(Watch && History.Append(Draft).Any(o=>o==null || o.Tax!=null || o.Acts?.Length!=0 ||
            o.Deals?.Length!=0 || o.Builds?.Length>0 || o.Declined?.Length>0 || o.Commands?.Length>0 || o.Steward!=null))
            throw new ArgumentException("看海模式由七镇自主经营，不能提交玩家指令。");
    }

    internal static Report Settle(World town,int month,Orders order)
    {
        if(order is null)throw new ArgumentException("缺少月度指令。");
        var row=town.RunMonth(month,order);
        if(row.Account.Errors.Count>0 || row.Before.Total==0)
            throw new ArgumentException($"第 {month+1} 月的结算无效。");
        return row;
    }

    public Result Replay()
    {
        Validate();
        World town = new(Seed,Watch);
        int[] initial = town.Ages;
        List<Report> ledger = [];
        foreach(var order in History)ledger.Add(Settle(town,ledger.Count,order));
        return Snapshot(town,initial,ledger);
    }

    internal Result Snapshot(World town,int[] initial,List<Report> ledger,bool incremental=false)
    {
        bool ended = ledger.Count == Town.Limit || ledger.LastOrDefault()?.After.Total == 0;
        // 增量响应仅发送当前年的汇总，完整回放保留全部年份。
        var years = incremental ? (ledger.Count==0 ? Array.Empty<Summary>() :
            [Summary.Of(ledger.GetRange((ledger.Count-1)/12*12,(ledger.Count-1)%12+1).ToArray())]) :
            ledger.GroupBy(r => r.Month/12).Select(g => Summary.Of(g.ToArray())).ToArray();
        return new(ledger, ended ? null : town.RunMonth(ledger.Count, Draft), initial, Mortality.Monthly,
                   Council.Programs, years, ledger.Count == 0 ? null : Summary.Of(ledger.ToArray()),
                   town.Map,Population.KgPerHungerDeath,town.Others,Transport.Map,Market.Recipes,Market.UnitOutput,Market.BasePrice,Town.Limit);
    }
}

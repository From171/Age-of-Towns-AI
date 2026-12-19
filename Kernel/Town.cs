namespace TownAI;

public record Report(int Month, Orders Orders, Population.Census Before, Population.Changes Changes,
                     Market.Sector[] Sectors, Inventory.Account Account, int HungerDeaths,
                     Population.Census After, int[] Ages, Government Government, Contract[] Contracts,
                     Welfare Well, Exchange.Settlement Current, LandReport Land, WorldReport World)
{
    public bool Supplied => Account.Goods.All(f => f.Lack == 0);
}

// 一次请求独立重演整段政策历史。预览只在本次实例上结算，刷新不改变进度。
public sealed class Town(int seed, Place place)
{
    readonly Council council = new();
    public int[] Ages => population.Ages();
    readonly Population population = new();
    readonly Land land = new(seed,place.Side);
    Market.Sector[]? previous;
    Government? government;
    public TownMap Map=>land.Snapshot(previous??throw new InvalidOperationException());
    readonly Inventory inventory = new(place.Initial);
    int[] prices = new int[Market.Count];
    int shortagePenalty;
    readonly decimal[] exports=new decimal[Market.Count];
    public const int Limit = 360;

    public record Opening(Orders Orders, Government Council, Population.Census Before, LandReport Land,
                          Welfare Well, Market.Sector[] Sectors, Exchange.Counter Counter);

    public Orders Govern(int month)=>Governor.Policy(month,inventory,population.Count().Total,government);
    public Opening Plan(int month,Opening opening)
    {
        var orders=opening.Orders with {
            Deals=opening.Counter.Decisions.ToArray(),
            Builds=Governor.Plan(month,land,opening,previous)
        };
        orders.Validate();
        return opening with {Orders=orders};
    }

    public Opening Open(int month, Orders orders,int[] arrived,int[] transit)
    {
        orders.Validate();
        var government=council.Decide(month,orders);
        var before=population.Count();
        var district=land.Begin(month,before.Total,[]);
        district=district with { Productivity=district.Productivity.Select((p,i)=>p*place.Yields[i]/100).ToArray() };
        var well=Welfare.Measure(government,Ages,shortagePenalty,inventory.WarehouseStock.Gold,
                                 district.Housing,before.UnemploymentRate);
        var monthly=Market.Monthly(before.Total,before.Working,well.ToolLife);
        var target=monthly.Select(n=>Math.Max(1,2*n)).ToArray();
        var stock=inventory.WarehouseStock.Items.Select((v,i)=>v+arrived[i]).ToArray();
        prices=Market.Quote(stock,target,prices,place.Yields);
        var sectors=Market.Evaluate(prices,government,well,district.Productivity,stock,monthly);
        return new(orders,government,before,district,well,sectors,
            new(stock,inventory,monthly,target,sectors,before.Total>0,arrived,transit,place.Yields));
    }

    public Report Close(int month, Opening start, Exchange.Settlement settlement, WorldReport world)
    {
        var (orders,government,before,district,well,sectors,_)=start;
        district=district with {Started=land.Start(month,orders.Builds??[])};
        var market=Land.Pay(settlement,district);
        this.government=government;
        previous=sectors;
        var rng = new Random(unchecked(seed + 1000003 * month));
        // 按四个月摊平补库缺口，订单以平滑后的实际出口计入。
        int[] targetJobs=new int[Market.Count];
        for(int i=0;i<Market.Count;i++)
        {
            exports[i]=(2*exports[i]+market.Sent[i])/3;
            decimal output=sectors[i].Output;
            if(output<=0)continue;
            int need=start.Counter.Monthly[i];
            int balance=2*need-market.Stock[i]-market.Transit[i];
            decimal planned=Math.Max(0,need*1.15m+exports[i]+balance/4m);
            targetJobs[i]=(int)Math.Ceiling(planned/output);
        }
        var changes = population.Advance(rng,sectors.Select(s=>s.Profit).ToArray(),
                                         government.Active(5),well.ExpectedBirths,district.Jobs,targetJobs);
        var current = population.Count();
        var inputs = Market.Produce(sectors,current.Jobs,market.Stock,start.Counter.Monthly,well);
        var account = inventory.Close(current.Total,sectors,inputs,market,government,district);
        var food = account.Goods[0];
        shortagePenalty = food.Lack*40/Math.Max(1,food.Need) +
                          account.Goods.Skip(1).Count(x=>x.Lack>0)*4;
        int deaths = population.Hunger(food.Lack);
        return new(month,orders,before,changes,sectors,account,deaths,population.Count(),
                   Ages,government,market.Contracts,well,market,district,world);
    }
}

public record Simulation(Orders[] History, Orders Draft, int Seed = 171)
{
    public record Result(List<Report> Ledger, Report? Preview, int[] InitialAges, double[] MortalityRates,
                         ProgramRule[] Rules, Summary[] Years, Summary? Lifetime, TownMap Map, int KgPerHungerDeath, TownMap[] Others,Transport.Network Network,Dictionary<int,Market.Recipe> Recipes,decimal[] UnitOutput,int[] BasePrice);
    public Result Replay()
    {
        if (History == null || Draft == null || History.Length > Town.Limit)
            throw new ArgumentException("存档无效或已超出 30 年。");
        World town = new(Seed);
        int[] initial = town.Ages;
        List<Report> ledger = [];
        foreach (var order in History)
        {
            if (order is null) throw new ArgumentException("缺少月度指令。");
            var row = town.RunMonth(ledger.Count, order);
            if (row.Account.Errors.Count > 0 || row.Before.Total == 0)
                throw new ArgumentException($"第 {ledger.Count + 1} 月的结算无效。");
            ledger.Add(row);
        }
        bool ended = ledger.Count == Town.Limit || ledger.LastOrDefault()?.After.Total == 0;
        var years = ledger.GroupBy(r => r.Month/12).Select(g => Summary.Of(g.ToArray())).ToArray();
        return new(ledger, ended ? null : town.RunMonth(ledger.Count, Draft), initial, Mortality.Monthly,
                   Council.Programs, years, ledger.Count == 0 ? null : Summary.Of(ledger.ToArray()),
                   town.Map,Population.KgPerHungerDeath,town.Others,Transport.Map,Market.Recipes,Market.UnitOutput,Market.BasePrice);
    }
}

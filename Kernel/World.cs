namespace TownAI;

// 地图坐标采用 1600 × 900 图幅。各地禀赋是本情景的生产率百分比，物资顺序同 Market。
public record Place(string Name, int X, int Y, int Specialty, int Side, int[] Yields, int[] Initial);
public record Neighbor(int Id, string Name, int X, int Y, int Specialty, int Population, int Gold,
                       int[] Stock, int[] Prices, int[] Supply, int[] Demand, int[] Ask, int[] Bid,
                       int[] Output, int[] Used, int[] Shortage, int NetTrade, int[] NetGoods,
                       int Tax, bool Rationing, int EndPopulation, int EndGold, int[] EndStock,
                       int[] StorageChange, int[] Construction, int[] Reserves, int[] Laws,
                       int Capacity, int[] Productivity, int OpenPlots, int HungerDeaths,int Freight,int[] Transit,int[] Received,int[] Sent,int[] Monthly,int Arrivals,int Appeal,
                       int Happiness,int Revenue,int OpeningGold,int Born,int Natural,int Unemployed,int Jobs,int[] Depleted);
public record Shipment(int Seller, int Buyer, int Item, int Quantity, int Price, bool Contract,int Depart,int Arrival,int Freight,int Request=0,int Strategy=0,int Ambush=-1,bool Delegated=false,int Lost=0)
{
    public int Delivered=>Quantity-Lost;
    public int SellerFee=>Freight/2;
    public int BuyerFee=>Freight-SellerFee;
    public int Value => Quantity*Price;
}
public record TradeRequest(int Id,Deal Deal,int Price);
public record WorldReport(Neighbor[] Towns, Shipment[] Trades,TradeRequest[] Requests,Shipment[] InTransit,Shipment[] Arrivals,Defense Defense,bool Delegating);

public sealed class World
{
    public static readonly Place[] Places=[
        new("河谷镇",764,428,-1,21,[100,100,100,100,100,100,100,100],[2400,360,540,260,220,180,460,125]),
        new("金穗镇",388,612,0,23,[195,85,112,122,132,120,85,125],[4560,520,355,365,520,235,860,155]),
        new("铁峰堡",548,220,1,15,[123,318,115,117,115,118,292,115],[1500,845,280,335,170,155,1030,215]),
        new("杉木镇",1012,228,2,19,[122,89,185,121,124,126,153,125],[1750,490,1250,300,225,200,395,215]),
        new("白帆港",1220,484,3,25,[123,95,115,211,125,132,92,139],[1530,540,330,865,170,355,980,345]),
        new("南溪镇",884,652,5,17,[135,94,125,125,182,184,91,125],[3210,535,335,290,525,550,920,140]),
        new("石桥镇",300,332,7,13,[123,284,119,128,115,121,325,173],[1640,370,380,590,155,150,700,450])
    ];
    readonly bool watch;
    readonly Town[] towns;
    readonly Exchange exchange=new();
    readonly Garrison garrison=new();
    bool delegating;
    public int[] Ages=>towns[0].Ages;
    public TownMap Map=>towns[0].Map;
    public TownMap[] Others=>towns.Skip(1).Select(t=>t.Map).ToArray();

    World(World source)
    {
        watch=source.watch;
        towns=source.towns.Select(t=>t.Fork()).ToArray();
        exchange=source.exchange.Fork();
        garrison=source.garrison.Fork();delegating=source.delegating;
    }
    internal World Fork()=>new(this);

    public World(int seed=171,bool watch=false)
    {
        this.watch=watch;
        towns=Places.Select((p,i)=>new Town(unchecked(seed+7919*i),p,i)).ToArray();
    }

    // 所有镇共用同一套人口、土地、生产和财政规则。先冻结报价，再清算，最后各镇生产消费。
    public Report RunMonth(int month, Orders player)
    {
        var arrivals=exchange.Receive(month);
        var open=towns.Select((t,i)=>t.Open(month,i==0&&!watch?player:t.Govern(month),
            Exchange.Cargo(arrivals,i),Exchange.Cargo(exchange.InTransit,i))).ToArray();
        var counters=open.Select(o=>o.Counter).ToArray();
        var defense=garrison.Resolve(month,towns[0],open[0],watch);
        if(player.Steward is 0 or 2)delegating=player.Steward==2;
        var (trades,requests)=exchange.Clear(month,player,open,watch,defense,delegating || player.Steward==1);
        var snapshot=new WorldReport(new Neighbor[towns.Length],trades,requests,exchange.InTransit.ToArray(),arrivals,defense,delegating);
        Report? home=null;
        for(int i=0;i<towns.Length;i++)
        {
            var c=counters[i];
            var p=Places[i];
            if(i!=0||watch)open[i]=towns[i].Plan(month,open[i]);
            var report=towns[i].Close(month,open[i],c.Settle(),snapshot);
            if(i==0)home=report;

            var g=report.Account.Goods;
            int[] Items(Func<int,int> f)=>Enumerable.Range(0,Market.Count).Select(f).ToArray();
            snapshot.Towns[i]=new(i,p.Name,p.X,p.Y,p.Specialty,report.Before.Total,c.Gold,c.Stock,
                Items(k=>c.Sectors[k].Price),Items(c.Supply),Items(k=>c.Demand(k,i!=0)),
                Items(k=>Exchange.Ask(i,0,k,c)),Items(k=>Exchange.Bid(i,0,k,c)),
                Items(k=>g[k].Made),Items(k=>g[k].Input+g[k].Used),Items(k=>g[k].Lack),
                report.Account.Money.Trade,Items(k=>g[k].Trade),report.Government.Tax,
                report.Government.Active(9),report.After.Total,report.Account.Money.End,Items(k=>g[k].End),
                Items(k=>g[k].Store),report.Land.Materials,c.Stored,report.Government.Laws.Select(l=>l.Id).ToArray(),
                report.Well.Capacity,report.Land.Productivity,report.Land.Size,report.HungerDeaths,c.Freight.Sum(),c.Transit,c.Received,c.Sent,c.Monthly,report.Development.Arrivals,report.Development.Appeal,
                report.Well.Happiness,report.Account.Money.Tax,report.Account.Money.Start,report.Changes.Born,
                report.Changes.Natural,report.After.Unemployed,report.Land.Jobs.Sum(),report.Land.Resources.Depleted(report.Sectors));
        }
        return home!;
    }
}

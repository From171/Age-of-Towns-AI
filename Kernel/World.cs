namespace TownAI;

// 地图坐标采用 1600 × 900 图幅。各地禀赋是本情景的生产率百分比，物资顺序同 Market。
public record Place(string Name, int X, int Y, int Specialty, int Side, int[] Yields, int[] Initial);
public record Neighbor(int Id, string Name, int X, int Y, int Specialty, int Population, int Gold,
                       int[] Stock, int[] Prices, int[] Supply, int[] Demand, int[] Ask, int[] Bid,
                       int[] Output, int[] Used, int[] Shortage, int NetTrade, int[] NetGoods,
                       int Tax, bool Rationing, int EndPopulation, int EndGold, int[] EndStock,
                       int[] StorageChange, int[] Construction, int[] Reserves, int[] Laws,
                       int Capacity, int[] Productivity, int OpenPlots, int HungerDeaths,int Freight,int[] Transit,int[] Received,int[] Sent,int[] Monthly);
public record Shipment(int Seller, int Buyer, int Item, int Quantity, int Price, bool Contract,int Depart,int Arrival,int Freight,int Request=0)
{
    public int Value => Quantity*Price;
}
public record TradeRequest(int Id,Deal Deal,int Price);
public record WorldReport(Neighbor[] Towns, Shipment[] Trades,TradeRequest[] Requests,Shipment[] InTransit,Shipment[] Arrivals);

public sealed class World
{
    public static readonly Place[] Places=[
        new("河谷镇",760,430,-1,21,[100,100,100,100,100,100,100,100],[2400,360,540,260,220,180,460,125]),
        new("金穗镇",390,612,0,23,[135,88,92,92,118,95,90,96],[4560,180,355,365,520,235,390,155]),
        new("铁峰堡",547,219,1,15,[92,138,91,101,88,92,125,98],[1500,845,280,335,170,155,1030,215]),
        new("杉木镇",1015,228,2,19,[96,89,142,96,95,99,93,103],[1750,195,1250,300,225,200,395,215]),
        new("白帆港",1220,480,3,25,[93,95,93,128,91,109,92,118],[1530,265,330,865,170,355,410,345]),
        new("南溪镇",883,655,5,17,[114,94,92,96,128,136,91,94],[3210,290,335,290,525,550,420,140]),
        new("石桥镇",300,333,7,13,[94,107,96,108,94,91,111,134],[1640,370,380,590,155,150,700,450])
    ];
    readonly Town[] towns;
    readonly Exchange exchange=new();
    public int[] Ages=>towns[0].Ages;
    public TownMap Map=>towns[0].Map;
    public TownMap[] Others=>towns.Skip(1).Select(t=>t.Map).ToArray();

    World(World source)
    {
        towns=source.towns.Select(t=>t.Fork()).ToArray();
        exchange=source.exchange.Fork();
    }
    internal World Fork()=>new(this);

    public World(int seed=171)
    {
        towns=Places.Select((p,i)=>new Town(unchecked(seed+7919*i),p)).ToArray();
    }

    // 所有镇共用同一套人口、土地、生产和财政规则。先冻结报价，再清算，最后各镇生产消费。
    public Report RunMonth(int month, Orders player)
    {
        var arrivals=exchange.Receive(month);
        var open=towns.Select((t,i)=>t.Open(month,i==0?player:t.Govern(month),
            Exchange.Cargo(arrivals,i),Exchange.Cargo(exchange.InTransit,i))).ToArray();
        var counters=open.Select(o=>o.Counter).ToArray();
        var (trades,requests)=exchange.Clear(month,player,open);
        var snapshot=new WorldReport(new Neighbor[towns.Length],trades,requests,exchange.InTransit.ToArray(),arrivals);
        Report? home=null;
        for(int i=0;i<towns.Length;i++)
        {
            var c=counters[i];
            var p=Places[i];
            if(i!=0)open[i]=towns[i].Plan(month,open[i]);
            var report=towns[i].Close(month,open[i],c.Settle(),snapshot);
            if(i==0)home=report;

            var g=report.Account.Goods;
            int[] Items(Func<int,int> f)=>Enumerable.Range(0,Market.Count).Select(f).ToArray();
            snapshot.Towns[i]=new(i,p.Name,p.X,p.Y,p.Specialty,report.Before.Total,c.Gold,c.Stock,
                Items(k=>c.Sectors[k].Price),Items(c.Supply),Items(c.Demand),
                Items(k=>Exchange.Ask(i,0,k,c)),Items(k=>Exchange.Bid(i,0,k,c)),
                Items(k=>g[k].Made),Items(k=>g[k].Input+g[k].Used),Items(k=>g[k].Lack),
                report.Account.Money.Trade,Items(k=>g[k].Trade),report.Government.Tax,
                report.Government.Active(9),report.After.Total,report.Account.Money.End,Items(k=>g[k].End),
                Items(k=>g[k].Store),report.Land.Materials,c.Stored,report.Government.Laws.Select(l=>l.Id).ToArray(),
                report.Well.Capacity,report.Land.Productivity,report.Land.Size,report.HungerDeaths,c.Freight.Sum(),c.Transit,c.Received,c.Sent,c.Monthly);
        }
        return home!;
    }
}

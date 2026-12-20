namespace TownAI;

// 同一月初复制两份状态，只改变一条指令。施工期计入成本，完工后观察最多 12 个月。
internal sealed record Forecast(Simulation Game,BuildOrder? Build=null,int? Law=null)
{
    public record Impact(int Months,int Delay,int Jobs,int Capacity,int[] Output,int Tax,int Net,
        int Population,int Arrivals,int Happiness,int Born,int Unemployed,int Cost,int? Payback,
        int Shortage,int EndStock,int OnDuty);

    public Impact Compare(World initial,CancellationToken cancel)
    {
        if(Game.Watch)throw new ArgumentException("看海模式不能试算指令。");
        int m=Game.History.Length;
        if(m>=Town.Limit || (Law==null)==(Build==null))throw new ArgumentException("请选择一项可用的决策。");
        var current=Game.Draft;
        current.Validate();
        var candidate=Build!=null?current with {Builds=[..current.Builds??[],Build]}:
            current with {Acts=[..current.Acts,Law!.Value]};
        var baseline=initial.Fork();
        var change=initial.Fork();
        int cost=0,delay=0,tax=0,net=0,arrivals=0,born=0;
        int[] output=new int[Market.Count];
        int? paid=null;
        Report? first=null,after=null,a=null,b=null;
        int span=Math.Min(Town.Limit-m,12);
        for(int j=0;j<span;j++)
        {
            cancel.ThrowIfCancellationRequested();
            a=baseline.RunMonth(m+j,j==0?current:Orders.Default);
            b=change.RunMonth(m+j,j==0?candidate:Orders.Default);
            if(a.Account.Errors.Count>0 || b.Account.Errors.Count>0)throw new ArgumentException("当月订单冲突，无法比较。");
            if(j==0 && Build!=null)
            {
                var job=b.Land.Started.Last();
                delay=job.Finish-m;
                cost=job.Gold;
                span=Math.Min(Town.Limit-m,delay+12);
            }
            net=b.Account.Money.End-a.Account.Money.End;
            if(j>=delay)
            {
                first??=a;after??=b;
                tax+=b.Account.Money.Tax-a.Account.Money.Tax;
                for(int k=0;k<output.Length;k++)output[k]+=b.Sectors[k].Production-a.Sectors[k].Production;
                if(cost>0 && net>=0)paid??=j+1;
            }
            born+=b.Changes.Born-a.Changes.Born;
            arrivals+=b.Development.Arrivals-a.Development.Arrivals;
            if(a.After.Total==0 || b.After.Total==0)throw new ArgumentException("对照期内有人口归零的情景。");
        }
        int item=Build?.Kind is >=0 and <Market.Count?Build.Kind:0;
        return new(span,delay,after!.Land.Jobs.Sum()-first!.Land.Jobs.Sum(),after.Well.Capacity-first.Well.Capacity,
            output,tax,net,b!.After.Total-a!.After.Total,arrivals,after.Well.Happiness-first.Well.Happiness,
            born,b.After.Unemployed-a.After.Unemployed,cost,paid,b.Account.Goods.Sum(g=>g.Lack),
            b.Account.Goods[item].End,b.Sectors[item].OnDuty-a.Sectors[item].OnDuty);
    }
}

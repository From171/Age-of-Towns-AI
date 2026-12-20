namespace TownAI;

// 物资和职业的固定顺序：粮食/农民、矿石/矿工、木材/伐木工、工具/工人、亚麻、衣物、煤炭、器皿。
// Months 为 0 表示调库，1 为一次性交付，其余为按月合同。
public record Deal(int Item,int Quantity,int Months,int Partner=0,int Request=0,int Strategy=0);
public sealed record Orders(int? Tax, int[] Acts, Deal[] Deals, BuildOrder[]? Builds=null,int[]? Declined=null,
    Command[]? Commands=null,int? Steward=null)
{
    public static Orders Default => new(null,[],[]);
    public void Validate(bool autonomous=false)
    {
        if (Steward is <0 or >2 || Commands?.Length>64 || Tax is <0 or >30 || Acts == null || Acts.Any(i=>i<0||i>=Council.Programs.Length) ||
            Acts.Distinct().Count()!=Acts.Length || Deals == null || Deals.Length>64 || Builds?.Length>Land.HomeSide*Land.HomeSide ||
            Declined?.Length>World.Places.Length || (Declined!=null && Declined.Distinct().Count()!=Declined.Length) ||
            Deals.Any(d=>d is null || d.Item is <0 or >=Market.Count || d.Quantity is 0 or <-100000 or >100000 ||
                         d.Strategy is <0 or >4 || d.Request<0 || d.Months is not (0 or 1 or 6 or 12 or 18 or 24) || d.Partner<0 || d.Partner>=World.Places.Length ||
                         (d.Months==0 ? d.Partner!=0 : !autonomous && d.Partner==0)))
            throw new ArgumentException("政策或订单超出范围。");
    }
}

public static class Market
{
    public const int Count=8;
    public static readonly string[] Names=["粮食","矿石","木材","工具","亚麻","衣物","煤炭","器皿"];
    public static readonly int[] BasePrice=[10,23,19,65,22,58,16,52];
    public static readonly decimal[] UnitOutput=[7.6m,2.15m,2.72m,2.12m,2.15m,2.1m,4.08m,1.82m];
    static readonly int[] Cost=[10,6,7,9,7,10,8,9];
    // 配方以一批为单位。不足一批的原料向上取整。工具磨损另算。
    public record Recipe(int Batch,int[] Ingredients);
    public static readonly Dictionary<int,Recipe> Recipes=new(){
        [3]=new(4,[0,2,1,0,0,0,1,0]),
        [5]=new(1,[0,0,0,0,1,0,0,0]),
        [7]=new(2,[0,1,0,0,0,0,1,0])
    };
    public static int[] Needs(int n,bool ration=false,int comfort=0)=>
        [ration?(85*n+99)/100:n,0,(n+7)/8,(n+39)/40,0,(n*(100+comfort)+999)/1000,(3*n+19)/20,(3*n*(100+comfort)+3999)/4000];
    public static int[] Monthly(int people,int workers,int life,int comfort=0)
    {
        var need=Needs(people,false,comfort);
        need[3]+=(workers+life-1)/life+4;
        foreach(var (k,r) in Recipes)
            for(int j=0;j<Count;j++)need[j]+=((need[k]+r.Batch-1)/r.Batch)*r.Ingredients[j];
        return need;
    }

    public static int[] Quote(int[] stock,int[] target,int[] previous,int[] yields)
    {
        return BasePrice.Select((basis,i)=>{
            int pressure=Math.Clamp(100-stock[i]*100/target[i],-100,100);
            // 地方禀赋修正单位供给成本，优势产区能以较低的报价出口。
            int price=(int)Math.Round(basis*(200+pressure)/(2m*yields[i]));
            return previous[i]==0?price:previous[i]+Math.Sign(price-previous[i])*((Math.Abs(price-previous[i])+1)/2);
        }).ToArray();
    }
    public record Sector(int Price,int Buy,int Sell,decimal Output,decimal Cost,decimal BaseProfit,
        decimal Profit,int Workers=0,int Production=0,int Tax=0,int Subsidy=0,int OnDuty=0,int Taxable=0,
        int Wear=0,int Planned=0,int Limit=0,int MaterialCost=0,int Realized=0,int[]? Inputs=null);

    public static Sector[] Evaluate(int[] prices,Government gov,Welfare well,int[] productivity,int[] stock,int[] monthly)
    {
        return prices.Select((price,i)=>{
            decimal bonus=i==0 && gov.Active(7)?1.2m:i==3 && gov.Active(8)?1.25m:
                i is 1 or 2 && gov.Active(13)?1.15m:1m;
            decimal output=UnitOutput[i]*bonus*well.Efficiency*productivity[i]/10000m;
            decimal cost=Cost[i]+prices[3]/(decimal)well.ToolLife;
            if(Recipes.TryGetValue(i,out var recipe))
                cost+=recipe.Ingredients.Select((v,k)=>v*prices[k]).Sum()*output/recipe.Batch;
            decimal profit=price*output-cost;
            // 目标两个月，额外保留半月可售库存。超储后降低预期回报，短缺时优先保供。
            decimal cover=stock[i]/(decimal)Math.Max(1,monthly[i]);
            decimal demand=Math.Clamp((2.5m-cover)*2,0,2);
            decimal net=(Math.Max(0,profit)*(100-gov.Tax+gov.Subsidies[i])/100m+
                         Math.Max(0,2-cover)*35)*demand;
            int spread=(price+9)/10;
            return new Sector(price,price+spread,price-spread,output,cost,profit,net);
        }).ToArray();
    }
    public static int[] Produce(Sector[] sectors,int[] jobs,int[] stock,int[] monthly,Welfare well,Endowment resources,bool warehouse)
    {
        int life=well.ToolLife;
        var inputs=new int[Count];
        // 资源产区须同时供给外镇，按可开采量留出出口仓位。
        int[] room=monthly.Select((n,i)=>Math.Max(0,
            (i is 1 or 2 or 6 && sectors[i].Output>UnitOutput[i]*1.7m?7*n:(7*n+1)/2)+(warehouse?2*n:0)-stock[i])).ToArray();
        room[1]=Math.Min(room[1],resources.Iron);
        room[6]=Math.Min(room[6],resources.Coal);
        room[2]=Math.Min(room[2],resources.Timber);
        var need=jobs.Select((n,i)=>sectors[i].Output<=0?0:
            (Math.Min(n,(int)Math.Ceiling(room[i]/sectors[i].Output))+life-1)/life).ToArray();
        int total=need.Sum(),available=Math.Min(total,stock[3]);
        int[] allocated=need.Select(n=>n*available/Math.Max(1,total)).ToArray();
        foreach(int i in Enumerable.Range(0,Count).OrderByDescending(i=>need[i]*available%Math.Max(1,total))
                                 .Take(available-allocated.Sum()))allocated[i]++;
        // 工具告急时，优先保证修造工具所必需的工人。不能无中生有。
        if(available<total && allocated[3]<need[3])
            foreach(int k in new[]{7,5,4,2,0,1,6})
            {
                int take=Math.Min(need[3]-allocated[3],allocated[k]/2);
                allocated[k]-=take;allocated[3]+=take;
            }
        // 先采集，再加工。新工具只供居民消费或下月开工，绝不循环投入。
        foreach(int i in new[]{0,1,2,4,6,3,5,7})
        {
            var s=sectors[i];
            int active=Math.Min(jobs[i],allocated[i]*life);
            int made=Math.Min(room[i],(int)(active*s.Output)),materialCost=0;
            int[] used=new int[Count];
            if(Recipes.TryGetValue(i,out var r))
            {
                for(int j=0;j<Count;j++)
                    if(r.Ingredients[j]>0)made=Math.Min(made,
                        (stock[j]+sectors[j].Production-inputs[j])/r.Ingredients[j]*r.Batch);
                for(int j=0;j<Count;j++)
                {
                    used[j]=((made+r.Batch-1)/r.Batch)*r.Ingredients[j];
                    inputs[j]+=used[j];
                    materialCost+=used[j]*sectors[j].Price;
                }
            }
            active=made==0?0:Math.Min(active,(int)Math.Ceiling(made/s.Output));
            int wear=(active+life-1)/life;
            inputs[3]+=wear;
            sectors[i]=s with {Workers=jobs[i],OnDuty=active,Wear=wear,Inputs=used,Limit=room[i],
                Planned=(int)(jobs[i]*s.Output),Production=made,MaterialCost=materialCost};
        }
        return inputs;
    }

    // 未使用的存货不产生税收。按当月实际使用和发运核算可计税数量，扣除全部开工成本。
    public static void Tax(Sector[] sectors,Inventory.Flow[] goods,Government g)
    {
        // 内销按居民可支付的常价封顶，出口按实收货款。缺货时不能以高估值放大税基。
        int availability=goods[0].Need==0?0:100*goods[0].Used/goods[0].Need;
        for(int i=0;i<Count;i++)
        {
            var f=goods[i];var s=sectors[i];
            int realized=Math.Min(s.Production,f.Used+f.Input+f.Construction+f.Sent);
            int domestic=Math.Max(0,realized-f.Sent);
            int value=domestic*BasePrice[i]*availability/100;
            int sold=f.ExportRevenue;
            int expenses=s.OnDuty*Cost[i]+s.Wear*Math.Min(BasePrice[3],sectors[3].Price);
            for(int k=0;k<Count;k++)expenses+=s.Inputs![k]*Math.Min(BasePrice[k],sectors[k].Price);
            int taxable=Math.Max(0,value+sold-expenses);
            sectors[i]=s with {Realized=realized,Taxable=taxable,Tax=taxable*g.Tax/100,Subsidy=taxable*g.Subsidies[i]/100};
        }
    }
}

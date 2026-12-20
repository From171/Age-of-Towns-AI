namespace TownAI;

// 镇长只读本镇的账户、地块和公开报价。决策最终都以 Orders 交给相同的结算入口。
public static class Governor
{
    public static Orders Policy(int month, Inventory inventory, int people, Government? last)
    {
        if(month%3!=0 || people==0)return Orders.Default;
        var stock=inventory.WarehouseStock;
        var changes=new List<int>();
        void Set(int id,bool desired)
        {
            var law=last?.Laws.FirstOrDefault(l=>l.Id==id);
            if((law!=null)!=desired && (law==null || law.Unlock<=month))changes.Add(id);
        }
        int cash=stock.Gold;
        bool low=stock.Food<people;
        Set(9,stock.Food<(last?.Active(9)==true?2*people:people));
        Set(7,low && cash>18000);
        Set(11,stock.Tool<250 && cash>13000);
        Set(8,stock.Tool<160 && stock.Items[1]>300 && stock.Items[2]>300 && cash>23000);
        Set(5,cash>(last?.Active(5)==true?34000:65000) && !low);
        Set(12,cash>(last?.Active(12)==true?70000:110000) && !low);
        // 资金紧张时避免继续提税压低开工效率，减少对外购口粮的依赖。
        int tax=cash<25000?23:cash>150000?14:cash>55000?18:22;
        return new(tax,changes.ToArray(),[]);
    }

    public static IEnumerable<Deal> Reserves(Exchange.Counter c,int population)
    {
        if(population==0)yield break;
        foreach(int i in new[]{0,3})
        {
            int goal=i==0?population:180;
            int floor=i==0?population:220;
            int top=i==0?3*population:600;
            int quantity=c.Stock[i]<floor ? -Math.Min(c.Stored[i],floor-c.Stock[i]) :
                Math.Min(Math.Max(0,goal-c.Stored[i]),Math.Max(0,c.Stock[i]-top));
            if(quantity!=0)yield return new(i,quantity,0);
        }
    }

    public static IEnumerable<TradeRequest> Invite(int month,Exchange.Counter[] towns)
    {
        var home=towns[0];
        // 每月轮换发起方。每镇最多一份，从真实缺口或富余中选择可支付的数量。
        for(int k=0;k<towns.Length-1;k++)
        {
            int id=1+(month+k)%(towns.Length-1);
            var town=towns[id];
            if(!town.Inhabited || !home.Inhabited)continue;
            int code=(month+1)*100+id;
            TradeRequest? best=null;
            int score=0;
            for(int i=0;i<Market.Count;i++)
            {
                int bid=Exchange.Bid(id,0,i,town),ask=Exchange.Ask(id,0,i,town);
                int sell=Transport.Path(0,id).Affordable(i,bid,town.Gold-6000,Math.Min(town.Demand(i),home.Stock[i]));
                int buy=Transport.Path(id,0).Affordable(i,ask,home.Gold,Math.Min(town.Excess(i),home.Demand(i,false)));
                int lot=i==0?180:40;
                int q=buy*ask>sell*bid?Math.Min(buy,lot):-Math.Min(sell,lot);
                int price=q>0?ask:bid;
                if(Math.Abs(q)*price<=score)continue;
                score=Math.Abs(q)*price;
                int months=(month+id)%2==1 && Math.Abs(q)>=12 && month+6<=Town.Limit
                    && !home.Due.Any(c=>c.Item==i) ? 6 : 1;
                int budget=q>0?home.Gold:town.Gold-6000;
                int per=Transport.Path(q>0?id:0,q>0?0:id).Affordable(i,price,budget/months,Math.Abs(q)/months);
                if(per>0)best=new(code,new(i,Math.Sign(q)*per,months,id,code),price);
            }
            if(best!=null)yield return best;
        }
    }

    // 优先修复将出现的短缺。库存充足才投资高利润产业，防止空岗无限扩张。
    public static BuildOrder[] Plan(int month,Land land,Town.Opening start,Market.Sector[]? prior,int zone)
    {
        var c=start.Counter;
        int people=start.Before.Total;
        if(people==0 || prior==null || land.UnderConstruction || month%3!=1 || c.Gold<6500)return [];
        var plots=land.Available.ToArray();
        int[] levels=Enumerable.Range(0,Market.Count+1).Select(k=>plots.Where(p=>p.Kind==k).Sum(p=>p.Level)).ToArray();
        int[] priority=[3,0,6,1,2,4,5,7];
        // 旧矿井在矿藏耗尽后仍有岗位，不能据此追加一笔无法开工的建设指令。
        bool CanExpand(int k)=>levels[k]>0 && levels[k]<14 &&
            (k!=1 || start.Land.Resources.Iron>0) && (k!=6 || start.Land.Resources.Coal>0);
        // 库存覆盖月数最短的短缺产业优先，同业过剩时不重复扩建。
        int kind=priority.Where(k=>CanExpand(k) && c.Stock[k]+c.Transit[k]<c.Monthly[k]*2 &&
            prior[k].Production<c.Monthly[k] && prior[k].OnDuty*10>=prior[k].Workers*8)
            .OrderBy(k=>(c.Stock[k]+c.Transit[k])*100/Math.Max(1,c.Monthly[k])).FirstOrDefault(-1);
        if(kind==-1 && c.Gold>21000 && people*100>=start.Well.Capacity*78)kind=Market.Count;
        if(kind==-1 && c.Gold>18000 && start.Before.Unemployed>=12)
            kind=priority.Where(k=>CanExpand(k) && prior[k].Workers>=start.Land.Jobs[k]*9/10 && c.Stock[k]<3*c.Monthly[k])
                         .OrderByDescending(k=>start.Sectors[k].Profit).FirstOrDefault(-1);
        if(kind==-1 && c.Gold>100000 && month<600 && !plots.Any(t=>t.Kind==10) && people>1650)
            kind=10;
        if(kind==-1 && zone==0 && c.Gold>35000 && month>=6)
        {
            int facility=land.Capacity(11)==0?11:land.Capacity(12)==0?12:-1;
            if(facility>=0 && month+5<Town.Limit && c.Stock[1]>=170 && c.Stock[2]>=230)
            {
                var site=plots.FirstOrDefault(p=>p.Kind<0 && (facility==11 || p.Water));
                if(site!=null)return [new(site.Id,facility)];
            }
        }
        if(kind==-1)
        {
            var idle=plots.FirstOrDefault(t=>t.Kind is >=0 and <Market.Count && t.Level==1 &&
                levels[t.Kind]>5 && c.Stock[t.Kind]>c.Monthly[t.Kind]*3 &&
                prior[t.Kind].Workers+Land.Plan(t.Kind).Jobs*2<=start.Land.Jobs[t.Kind]);
            return idle!=null && month+1<Town.Limit?[new(idle.Id,-1)]:[];
        }
        var plan=Land.Plan(kind);
        bool expand=kind==Market.Count || start.Before.Unemployed>=25;
        var best=kind==10 ? plots.Where(p=>p.Kind==-1).OrderBy(p=>p.Ore+p.Coal+p.Trees+p.Soil).FirstOrDefault() : plots.Where(t=>(t.Kind==-1 || t.Kind==kind && t.Level<3) && t.Yield[kind]>0)
            .OrderByDescending(t=>expand?t.Yield[kind]:t.Level).ThenByDescending(t=>t.Yield[kind]).FirstOrDefault();
        if(best==null)return [];
        int factor=best.Level+1;
        if(month+((plan.Months+best.Level)*100+59)/60>=Town.Limit || c.Gold<plan.Gold*factor+5000 ||
           c.Stock[2]<plan.Wood*factor+140 || c.Stock[1]<plan.Ore*factor+130)return [];
        return [new(best.Id,kind)];
    }
}

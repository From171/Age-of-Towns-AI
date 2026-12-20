namespace TownAI;

// 数量从河谷镇看，正数买入，负数卖出。合同总额只累计实际交付的货款。
public record Contract(int Item, int Quantity, int Price, int Start, int End, int Partner, int Filled,int Request=0,int Strategy=0,bool Delegated=false)
{
    public int Paid => Filled * Price;
}

public sealed class Exchange
{
    readonly List<(int Owner, Contract Deal)> contracts=[];
    const int N=Market.Count;
    public readonly List<Shipment> InTransit=[];
    internal Exchange Fork()
    {
        var copy=new Exchange();
        copy.contracts.AddRange(contracts);
        copy.InTransit.AddRange(InTransit);
        return copy;
    }
    public Shipment[] Receive(int month)
    {
        var items=InTransit.Where(t=>t.Arrival==month).ToArray();
        InTransit.RemoveAll(t=>t.Arrival==month);
        return items;
    }
    public static int[] Cargo(IEnumerable<Shipment> ships,int id)
    {
        int[] amount=new int[N];
        foreach(var s in ships)if(s.Buyer==id)amount[s.Item]+=s.Delivered;
        return amount;
    }
    public record Settlement(int[] Stock,int[] Stored,int Gold,int[] Spot,int[] Cover,int[] Paid,
        Contract[] Contracts,List<string> Errors,int[] Sent,int[] Received,int[] Transit,int[] Freight,int[] Revenue,int Military);

    public sealed class Counter(int[] stock,Inventory inventory,int[] monthly,int[] target,
        Market.Sector[] sectors,bool inhabited,int[] received,int[] transit,int[] yields)
    {
        public bool Inhabited=>inhabited;
        public readonly Market.Sector[] Sectors=sectors;
        public readonly int[] Monthly=monthly,Stock=stock,Stored=inventory.ReserveStock.Items.ToArray();
        public readonly int[] Received=received,Transit=transit,Sent=new int[N],Freight=new int[N];
        public int Military;
        public int Gold=inventory.WarehouseStock.Gold;
        public readonly int[] Revenue=new int[N],Paid=new int[N],Spot=new int[N];
        public readonly List<Contract> Due=[];
        public readonly List<Deal> Decisions=[];
        public readonly List<string> Errors=[];
        public int Supply(int i)=>inhabited?Math.Max(0,Stock[i]-target[i]*3/4):0;
        // 给玩家保留竞价机会。富裕的非优势产区愿意购入安全库存以上的周转货，
        // 只补至上限，已在途的订单也占用仓位。额外报价不参与自动撮合。
        public int Demand(int i,bool bufferAllowed=true)
        {
            if(!inhabited)return 0;
            int buffer=bufferAllowed && Gold>26000 && yields[i]<140 && Sectors[i].Output>0 ? Monthly[i]*4/5:0;
            return Math.Max(Deficit(i),target[i]+buffer-Stock[i]-Transit[i]);
        }
        public int Excess(int i)=>inhabited?Math.Max(0,Stock[i]-target[i]):0;
        public int Deficit(int i)
        {
            if(!inhabited)return 0;
            int gap=target[i]-Stock[i]-Transit[i];
            // 劣势产业可在安全库存内用低成本进口替代少量本地生产，避免依赖单一卖家。
            // 即使本镇能自给，若其他地区有含运费的成本优势，也可预购一小部分下月用量。
            int replace=yields[i]<140 && Transit[i]==0 && Gold>14500
                ? Math.Min(Monthly[i]/8,gap+Monthly[i]*(i==3?11:8)/10):0;
            return Math.Max(0,Math.Max(gap-target[i]/10,replace));
        }
        public Settlement Settle()=>new(Stock,Stored,Gold,Spot,new int[N],Paid,Due.ToArray(),Errors,Sent,Received,Transit,Freight,Revenue,Military);
    }

    // 货价与物流分账。双方平摊运费，奇数余金由买方负担，运费退出七镇经济。
    public static int Ask(int seller,int buyer,int i,Counter c)=>c.Sectors[i].Buy;
    public static int Bid(int buyer,int seller,int i,Counter c)=>Math.Max(1,c.Sectors[i].Sell);
    public (Shipment[],TradeRequest[]) Clear(int month,Orders orders,Town.Opening[] open,bool watch,Defense defense,bool delegateTrade)
    {
        var towns=open.Select(o=>o.Counter).ToArray();
        List<Shipment> tape=[];
        var home=towns[0];
        int Capacity(int seller,int buyer,int item,int price,int strategy)
        {
            var s=towns[seller];var b=towns[buyer];
            if(!s.Inhabited || !b.Inhabited)return 0;
            return Transport.Path(seller,buyer,strategy).Affordable(item,price,b.Gold,s.Stock[item]);
        }
        void Transfer(int seller,int buyer,int item,int n,int price,bool contract,int request,int strategy,bool delegated)
        {
            if(n==0)return;
            var s=towns[seller];var b=towns[buyer];
            var path=Transport.Path(seller,buyer,strategy);
            int fee=path.Charge(item,n);
            int ambush=defense.Ambush(path);
            var sale=new Shipment(seller,buyer,item,n,price,contract,month,month+path.Months+(ambush<0?0:1),fee,request,strategy,ambush,delegated,defense.Loss(ambush,n));
            if(sale.Delivered>0)InTransit.Add(sale);
            s.Sent[item]+=n;b.Transit[item]+=sale.Delivered;
            b.Freight[item]+=sale.BuyerFee;b.Gold-=sale.BuyerFee;
            s.Freight[item]+=sale.SellerFee;s.Gold-=sale.SellerFee;
            s.Stock[item]-=n;
            s.Revenue[item]+=sale.Value;s.Gold+=sale.Value; b.Gold-=sale.Value;
            s.Paid[item]-=sale.Value; b.Paid[item]+=sale.Value;
            if(!contract){s.Spot[item]-=n;b.Spot[item]+=n;}
            tape.Add(sale);
        }

        // 优先执行已签合同。缺货或缺钱时只交付可成交部分，未交付量不跨期、不扣款。
        contracts.RemoveAll(x=>x.Deal.End<month);
        foreach(var (owner,c) in contracts)
        {
            int seller=c.Quantity>0?c.Partner:owner, buyer=c.Quantity>0?owner:c.Partner;
            int n=Math.Min(Math.Abs(c.Quantity),Capacity(seller,buyer,c.Item,c.Price,c.Strategy));
            if(c.Delegated)n=c.Quantity>0
                ? Transport.Path(seller,buyer,c.Strategy).Affordable(c.Item,c.Price,home.Gold-6000-open[0].Land.Gold,n)
                : Math.Min(n,Math.Max(0,home.Excess(c.Item)-open[0].Land.Materials[c.Item]));
            Transfer(seller,buyer,c.Item,n,c.Price,true,c.Request,c.Strategy,c.Delegated);
            towns[owner].Due.Add(c with {Filled=n*Math.Sign(c.Quantity)});
        }

        // 两类镇长共用一个调库、报价、签约、扣款和发货入口。
        void Apply(int owner,Deal d,bool delegated=false)
        {
            int i=d.Item,q=d.Quantity,p=d.Partner;
            var local=towns[owner];
            string name=Market.Names[i];
            if(d.Months==0)
            {
                if(q>local.Stock[i] || -q>local.Stored[i]) {local.Errors.Add(name+"调拨超出库存。");return;}
                local.Stock[i]-=q;local.Stored[i]+=q;
                local.Decisions.Add(d);
                return;
            }
            var other=towns[p];
            int price=q>0?Ask(p,owner,i,other):Bid(p,owner,i,other);
            int seller=q>0?p:owner,buyer=q>0?owner:p;
            int max=Math.Min(q>0?other.Supply(i):other.Demand(i),Capacity(seller,buyer,i,price,d.Strategy));
            if(Math.Abs(q)>max)
            {
                local.Errors.Add($"受双方库存、需求与镇库限制，和{World.Places[p].Name}最多可交易{name} {max} 单位。");
                return;
            }
            if(d.Months>1)
            {
                if(local.Due.Any(c=>c.Item==i) || month+d.Months>Town.Limit || Math.Abs(q)>5000)
                {local.Errors.Add(name+"合同重叠、超出期限或超过每月 5,000 单位。");return;}
                var contract=new Contract(i,q,price,month,month+d.Months-1,p,q,d.Request,d.Strategy,delegated);
                contracts.Add((owner,contract));local.Due.Add(contract);
            }
            Transfer(seller,buyer,i,Math.Abs(q),price,d.Months>1,d.Request,d.Strategy,delegated);
            local.Decisions.Add(d);
        }

        int[] ids=Enumerable.Range(watch?0:1,towns.Length-(watch?0:1)).ToArray();
        if(month>0)foreach(int id in ids)
            foreach(var deal in Governor.Reserves(towns[id],open[id].Before.Total))Apply(id,deal);

        foreach(int item in new[]{3,0,6,1,2,4,5,7})
        {
            // 同时冻结各方供需，按 MARIUS 式 5–8、17 分配，执行时再核实钱货。
            int[] supply=towns.Select(t=>t.Deficit(item)>0?0:t.Excess(item)).ToArray();
            int[] demand=towns.Select(t=>t.Deficit(item)).ToArray();
            var f=new double[towns.Length,towns.Length];
            var rows=new double[towns.Length];
            var cols=new double[towns.Length];
            foreach(int a in ids)
            foreach(int b in ids)
            {
                if(a==b || supply[a]==0 || demand[b]==0)continue;
                var route=Transport.Path(a,b);
                int price=Ask(a,b,item,towns[a]);
                int lot=Math.Min(supply[a],demand[b]);
                // 持有成本按货值每月 1% 计入选商判断，不重复扣款。
                if(price*lot*(1+.01*route.Months)+(route.Charge(item,lot)+1)/2>towns[b].Sectors[item].Price*lot)continue;
                f[a,b]=supply[a]*(double)demand[b]/Math.Pow(route.Km,.6722631615);
                rows[a]+=f[a,b];
            }
            foreach(int a in ids)
            {
                double original=rows[a];
                if(original<=0)continue;
                foreach(int b in ids)
                {
                    if(supply[a]*f[a,b]/original<3){rows[a]-=f[a,b];f[a,b]=0;}
                    cols[b]+=f[a,b];
                }
            }
            foreach(int a in ids)
            foreach(int b in ids)
            {
                if(f[a,b]<=0)continue;
                int n=(int)Math.Min(supply[a]*f[a,b]/rows[a],demand[b]*f[a,b]/cols[b]);
                var route=Transport.Path(a,b);
                int price=Ask(a,b,item,towns[a]);
                int cash=towns[b].Gold-5500;
                n=route.Affordable(item,price,cash,Math.Min(n,towns[a].Excess(item)));
                if(n<8 || n*price*(1+.01*route.Months)+(route.Charge(item,n)+1)/2>towns[b].Sectors[item].Price*n)continue;
                bool term=n>=24 && towns[b].Stock[item]>=towns[b].Monthly[item] && month+6<=Town.Limit && !towns[b].Due.Any(c=>c.Item==item)
                    && cash>=price*n+12;
                Apply(b,new(item,term?n/6:n,term?6:1,a));
            }
        }

        // 邀约在玩家新订单之前冻结。客户端只能原样接受一次，未回复不会成交。
        if(watch)return (tape.ToArray(),[]);
        var offers=Governor.Invite(month,towns).ToArray();
        var handled=new HashSet<int>();
        foreach(int id in orders.Declined??[])
        {
            if(!offers.Any(o=>o.Id==id) || !handled.Add(id))throw new ArgumentException("贸易请求无效或已处理。");
        }
        foreach(var d in orders.Deals)
        {
            if(d.Request!=0 && (!offers.Any(o=>o.Deal==d) || !handled.Add(d.Request)))
                throw new ArgumentException("请求已过期、已处理或条款发生变化。");
            Apply(0,d);
            if(home.Errors.Count>0)break;
        }
        // 手动指令优先。逐品种选择含本方运费的最佳报价，留足工程款、材料和目标库存。
        if(delegateTrade && home.Errors.Count==0)
        {
            var land=open[0].Land;
            foreach(int i in new[]{3,0,6,1,2,4,5,7})
            {
                if(home.Due.Any(c=>c.Item==i) || orders.Deals.Any(d=>d.Item==i))continue;
                bool buy=home.Deficit(i)>0;
                int amount=buy?home.Deficit(i):home.Excess(i)-land.Materials[i];
                if(amount<6)continue;
                Deal? best=null;
                double score=0;
                foreach(int p in ids)
                {
                    if(orders.Declined?.Contains((month+1)*100+p)==true)continue;
                    var other=towns[p];
                    int price=buy?Ask(p,0,i,other):Bid(p,0,i,other);
                    var path=buy?Transport.Path(p,0):Transport.Path(0,p);
                    int limit=Math.Min(amount,buy?other.Excess(i):other.Demand(i));
                    int cash=(buy?home.Gold-land.Gold:other.Gold)-6000;
                    int lot=path.Affordable(i,price,cash,limit);
                    if(lot<6)continue;
                    int months=lot>=24 && month+6<=Town.Limit && (!buy || home.Stock[i]>=home.Monthly[i])?6:1;
                    int n=Math.Min(5000,lot/months);
                    int fee=path.Charge(i,n);
                    double margin=(buy?1:-1)*(home.Sectors[i].Price-price)-(buy?(fee+1)/2:fee/2)/(double)n;
                    if(buy)
                    {
                        int leg=defense.Ambush(path);
                        margin-=price*.01*(path.Months+(leg<0?0:1))+home.Sectors[i].Price*defense.Loss(leg,n)/(double)n;
                    }
                    if(margin<=score)continue;
                    score=margin;
                    best=new(i,buy?n:-n,months,p);
                }
                if(best!=null)Apply(0,best,true);
            }
        }
        return (tape.ToArray(),offers);
    }
}

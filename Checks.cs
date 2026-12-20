using System.Text.Json;
namespace TownAI;

static class Checks
{
    static void Verify(bool condition, string message)
    {
        if (!condition) throw new Exception(message);
    }
    static void Rejected(Action attempt)
    {
        try { attempt(); }
        catch (ArgumentException) { return; }
        throw new Exception("应拒绝这条指令");
    }

    static Orders Act(params int[] ids) => Orders.Default with { Acts=ids };
    static Orders Trade(params Deal[] deals) => Orders.Default with { Deals=deals };
    static Report First(Orders o)=>new World().RunMonth(0,o);
    // 原中心 7 × 7 的相对位置，扩图后仍检查同样的产业布局。
    static int Tile(int id)=>(Land.HomeSide/2+id/7-3)*Land.HomeSide+Land.HomeSide/2+id%7-3;
    static Orders Build(int plot,int kind)=>Orders.Default with {Builds=[new(Tile(plot),kind)]};
    static void CheckLandAndJobs()
    {
        var normal=Orders.Default;
        var office=new Land(171);
        var scheduled=office.Begin(0,1200,[new(Tile(0),10),new(Tile(1),8),new(Tile(2),8),new(Tile(3),8)]).Started;
        Verify(scheduled.Select(p=>p.Start).SequenceEqual(new[]{0,0,4,5}) && scheduled[3].Finish==8,"建工所与排队工期");
        for(int m=1;m<=8;m++)office.Begin(m,1200,[]);
        var parallel=office.Start(8,[new(Tile(4),0),new(Tile(5),0),new(Tile(6),0)]);
        Verify(parallel.All(p=>p.Start==8 && p.Finish==11),"建工所扩容提速");
        var start=Build(16,0);
        var map=new Land(1);
        Verify(map.Begin(0,1200,[]).Size==49 && map.Begin(1,1210,[]).Size==50 &&
               map.Begin(2,900,[]).Size==50 && map.Begin(3,9500,[]).Size==441,"土地扩张和上限");
        Rejected(()=>First(Orders.Default with {Builds=[new(0,0)]}));
        Rejected(()=>First(Build(16,1)));
        Rejected(()=>First(Build(24,-1)));
        Rejected(()=>new Simulation([start],start).Replay());
        Rejected(()=>First(start with { Deals=[new(2,540,0)] }));
        var result=new Simulation([start,normal,normal,normal],normal).Replay();
        TownMap[] maps=[result.Map,..result.Others];
        Verify(maps.Select(m=>m.Side).Distinct().Count()==7 && maps.All(m=>m.Plots.Length==m.Side*m.Side),"七镇地界");
        foreach(var town in result.Preview!.World.Towns)
        {
            var mapView=maps[town.Id];
            for(int k=0;k<Market.Count;k++)
            {
                var facilities=mapView.Buildings.Where(f=>mapView.Plots[f.Plot].Kind==k);
                Verify(facilities.Sum(f=>f.Production)==town.Output[k] &&
                    facilities.All(f=>f.OnDuty<=f.Workers && f.Workers<=f.Jobs),"地块实产与开工");
                if(town.Id==0)Verify(facilities.Sum(f=>f.Workers)==result.Preview.Sectors[k].Workers &&
                    facilities.Sum(f=>f.Jobs)==result.Preview.Land.Jobs[k],"本镇岗位合计");
            }
        }
        var a=result.Ledger[0]; var c=result.Preview!;
        Verify(a.Current.Gold==17400 && a.Current.Stock[2]==510 && a.Account.Goods[2].Trade==0 &&
               a.Account.Money.Trade==0 && result.Lifetime!.Money.Construction==600 &&
               result.Lifetime.Goods[2].Construction==30,"建设扣费与交易分账");
        Verify(a.Land.Jobs[0]==200 && result.Ledger[1].Land.Jobs[0]==200 && c.Land.Jobs[0]==250 &&
               c.Land.Productivity[0]==116 && c.Land.Finished.Length==1 && c.Changes.Chosen[0]<=c.Changes.Openings[0],"完工月岗位和临水肥力");
        var mine=new Simulation([Build(18,1),normal,normal,normal,normal],normal).Replay().Preview!;
        Verify(mine.Land.Productivity[1]==114 && mine.Land.Jobs[1]==100,"富矿开采");
        var house=new Simulation([Build(27,8),normal,normal,normal],normal).Replay().Preview!;
        Verify(house.Well.Capacity==2600,"住宅影响承载力");
        var upgrade=new Simulation([Build(23,0),normal,normal,normal,normal,normal,normal],normal).Replay().Preview!;
        Verify(upgrade.Land.Jobs[0]==250 && upgrade.Land.Productivity[0]==105,"升级");
        var closed=new Simulation([normal with {Builds=[new(Tile(31),-1),new(Tile(38),-1)]},normal],normal).Replay();
        var loss=closed.Ledger[1];
        Verify(loss.Land.Jobs[3]==0 && loss.Sectors[3].Production==0 && loss.Changes.Displaced>0 &&
               loss.After.Unemployed>100 && closed.Preview!.Well.JobPenalty>12,"拆除、失业及次月幸福度");
        var hiring=new Population();
        Array.Clear(hiring.workingPop);
        hiring.workingPop[3]=new([250,0,0,0,0,0,0,0,98]);
        hiring.ChildPop[^1]=2;
        var hired=hiring.Advance(new Random(7),new decimal[Market.Count],false,0,
             [250,0,0,0,0,0,0,100]);
        Verify(hired.YoungHires[7]==2 && hired.Rehired[7]==98 && hired.Unemployed==0 &&
               hiring.Count().Jobs[7]==100,"即使评分为零，100 个空岗也能当月全部招满");
        // 保留一名待业者和在职农民，让新行业提供极高收益。
        for(int gap=2;gap<=4;gap++)
        {
            var queue=new Population();
            Array.Clear(queue.workingPop);
            queue.workingPop[3]=new([250,0,0,0,0,0,0,0,1]);
            queue.ChildPop[^1]=2;
            var c1=queue.Advance(new Random(7),[0,0,0,0,0,0,0,10000],false,0,
                 [250,0,0,0,0,0,0,gap]);
            Verify(c1.YoungHires[7]==2 && c1.Rehired[7]==(gap>2?1:0) &&
                   queue.Count().Jobs[7]==Math.Min(3,gap) && c1.Applicants==3,"新成年优先，其次失业者，在职者不转职");
        }
        var pop=new Population();
        Array.Clear(pop.workingPop);
        pop.workingPop[5]=new([0,0,0,0,0,0,0,0,10]);
        var hires=pop.Advance(new Random(7),[100,0,0,0,0,0,0,0],false,0,[1,3,0,0,0,0,0,0]);
        Verify(hires.YoungHires.Sum()==hires.Adults && hires.YoungHires[0]==1 && hires.Rehired[0]==0 &&
               hires.Rehired.Sum()==4-hires.Adults && pop.Count().Jobs.Sum()==4 && pop.Count().Unemployed>0,
               "新成年优先、失业补位、空缺不足");
    }
    static void CheckPlayback()
    {
        var cache=new Playback();
        var blank=Orders.Default;
        foreach(int invalid in new[]{2,3,5,7,13,23})Rejected(()=>First(Trade(new Deal(0,1,invalid,1))));
        foreach(int valid in new[]{6,12,18,24})Verify(First(Trade(new Deal(0,1,valid,1))).Contracts.Single().End==valid-1,"半年单位签约");
        var watch=new Simulation(Enumerable.Repeat(blank,24).ToArray(),blank,171,true);
        Rejected(()=>cache.Run(watch with {Draft=Act(5)}));
        var viewing=cache.Run(watch);
        Verify(viewing.Ledger.All(r=>r.World.Requests.Length==0) && viewing.Ledger.Any(r=>r.Orders.Deals.Length>0)
            && JsonSerializer.Serialize(viewing)==JsonSerializer.Serialize(watch.Replay()),"看海独立决策和重演");
        Verify(cache.Run(watch with {Watch=false}).Ledger[0].World.Requests.Length>0,"同种子双模式隔离");
        var first=Build(16,0) with {Acts=[5],Deals=[new(0,100,6,1)]};
        Orders[] history=[first,blank,blank,blank,blank,blank,blank,blank,blank,blank,blank,blank,blank];
        var baseline=new Simulation(history,blank).Replay();
        for(int n=0;n<=history.Length;n++)
        {
            var frame=cache.Run(new Simulation(history[..n],blank));
            var delta=Playback.Changes(cache.Run(new Simulation(history[..n],blank),incremental:true),Math.Max(0,n-1));
            Verify(JsonSerializer.Serialize(delta)==JsonSerializer.Serialize(Playback.Changes(frame,Math.Max(0,n-1))),"增量汇总与全量等价");
            if(n>0)Verify(JsonSerializer.Serialize(delta.Ledger.Single())==
                JsonSerializer.Serialize(baseline.Ledger[n-1]),"逐月增量账本等于完整重演");
            if(n==history.Length)Verify(JsonSerializer.Serialize(frame)==JsonSerializer.Serialize(baseline),
                "跨年累计、施工、交易、月龄和预演完全一致");
        }
        void Compare(Simulation candidate)=>Verify(JsonSerializer.Serialize(cache.Run(candidate))==
            JsonSerializer.Serialize(candidate.Replay()),"暂停改令、回退、历史分支与种子隔离");
        // 使用本局实际邀约，覆盖接受后立即读档、播放跨月和清空缓存后的读档。
        var start=new Simulation([blank,blank],blank);
        var offer=cache.Run(start).Preview!.World.Requests.First(o=>o.Deal.Months>1);
        var accepted=Trade(offer.Deal);
        var pending=start with {Draft=accepted};
        Compare(pending);
        var resumed=start with {History=[..start.History,accepted,blank,blank]};
        var continued=cache.Run(resumed);
        Verify(continued.Ledger.Skip(2).All(r=>r.World.Trades.Count(t=>t.Request==offer.Id)==1) &&
               JsonSerializer.Serialize(new Playback().Run(resumed))==JsonSerializer.Serialize(continued),
               "新局接受半年合约，刷新和续玩每期只发运一次");
        Compare(new(history[..12],Act(12)));
        Compare(new(history[..12],blank));
        Compare(new([blank,blank,blank],first));
        Compare(new([first,blank],blank,2));
        Rejected(()=>cache.Run(new([first,first],blank)));
        Compare(new([first,blank],blank));
    }

    static void CheckRegionsAndForecast()
    {
        var blank=Orders.Default;
        var cache=new Playback();
        var fresh=new Simulation([],blank);
        var original=cache.Run(fresh);
        var maps=new[]{original.Map}.Concat(original.Others).ToArray();
        Verify(maps[3].Plots.Count(t=>t.Trees>0)==282 && maps[3].Plots.Max(t=>t.Trees)==3,"苍松林海覆盖率、质量");
        Verify(maps[2].Plots.Count(t=>t.Ore>0)>maps[0].Plots.Count(t=>t.Ore>0),"山地铁矿分布");
        foreach(var i in new[]{1,4,5})
            Verify(maps[i].Resources is {IronMax:0,CoalMax:0} && maps[i].Plots.All(t=>t.Kind is not (1 or 6)),"无矿地区不得开矿");
        for(int i=0;i<maps.Length;i++)
        {
            var other=new Land(1027,maps[i].Side,i).Begin(0,1200,[]).Resources;
            var res=maps[i].Resources;
            Verify(other.IronMax==res.IronMax && other.CoalMax==res.CoalMax &&
                other.TimberMax==res.TimberMax,"种子不改变资源总量");
        }
        var project=new BuildOrder(Tile(16),0);
        var prediction=cache.Compare(new(fresh,project));
        var orders=Enumerable.Repeat(blank,prediction.Months).ToArray();
        var idle=new Simulation(orders,blank).Replay();
        orders[0]=blank with {Builds=[project]};
        var farm=new Simulation(orders,blank).Replay();
        Verify(prediction.Jobs==50 && prediction.Arrivals>0 && prediction.Delay==4 &&
            prediction.Net==farm.Lifetime!.Money.End-idle.Lifetime!.Money.End &&
            prediction.Population==farm.Ledger[^1].After.Total-idle.Ledger[^1].After.Total &&
            prediction.Arrivals==farm.Lifetime.Arrivals-idle.Lifetime.Arrivals,"建设试算与实际对账");
        Verify(cache.Compare(new(fresh,Law:15)).Happiness==3,"政策试算");
        Verify(JsonSerializer.Serialize(original)==JsonSerializer.Serialize(cache.Run(fresh)),"试算不得改变进度、矿藏或合同");
        Verify(new Endowment(0,0,0,0,0,0).MonthlyGrowth(true)==0,"无林地不再生");
        var empty=new Endowment(0,0,0,0,0,0);
        var depleted=new Land(171);
        var full=depleted.Begin(0,1200,[]).Resources;
        var exhausted=original.Preview!.Sectors.Select(s=>s with {Production=0}).ToArray();
        exhausted[1]=exhausted[1] with {Production=full.Iron};
        exhausted[6]=exhausted[6] with {Production=full.Coal};
        Verify(full.Depleted(exhausted).SequenceEqual(new[]{1,6}) && empty.Depleted(exhausted).Length==0,
            "只提示本月首次采尽的矿藏");
        depleted.Harvest(exhausted,false);
        foreach(var tile in depleted.Available.Where(p=>p.Kind is 1 or 6))
            Rejected(()=>depleted.Start(1,[new(tile.Id,tile.Kind)]));
        var row=original.Preview!;
        var sectors=row.Sectors.ToArray();
        Market.Produce(sectors,row.Before.Jobs,row.Current.Stock,row.World.Towns[0].Monthly,row.Well,empty,false);
        Verify(sectors[1].Production+sectors[6].Production+sectors[2].Production==0,"枯竭后停止采出");
        Rejected(()=>new Simulation(Enumerable.Repeat(blank,Town.Limit+1).ToArray(),blank).Replay());
    }

    static void CheckDefenseAndDelegation()
    {
        var blank=Orders.Default;
        Orders CommandOrder(params Command[] commands)=>blank with {Commands=commands};
        Rejected(()=>First(CommandOrder(new Command("hire",0))));
        Rejected(()=>First(CommandOrder(new Command("escort",99))));
        Rejected(()=>First(Build(0,12)));
        Rejected(()=>new Simulation([],blank with {Steward=2},Watch:true).Replay());
        var build=blank with {Builds=[new(Tile(0),11),new(Tile(16),12)]};
        var orders=Enumerable.Repeat(blank,9).ToArray();
        orders[0]=build;
        var first=new Simulation(orders[..5],blank).Replay();
        Verify(first.Preview!.World.Defense.Capacity.SequenceEqual(new[]{2,2}),"兵营、船坞完工提供驻地");
        // 第 10 月（下标 9），金穗镇顺流至河谷镇的第 7 号水路遭遇海盗。
        var ship=Trade(new Deal(0,100,1,1));
        var cache=new Playback();
        var baseGame=new Simulation(orders,ship);
        var raid=cache.Run(baseGame).Preview!;
        var delayed=raid.World.Trades.Single(t=>t.Buyer==0);
        Verify(delayed.Ambush==7 && delayed.Arrival==11 && delayed.Lost==14 && delayed.Delivered==86 && raid.Current.Transit[0]==86,"海盗劫货并延误一月");
        var escort=ship with {Commands=[new("hire",1),new("escort",7)]};
        var guarded=cache.Run(baseGame with {Draft=escort}).Preview!;
        Verify(guarded.World.Defense.Dangers[7].NextRaid==14 && raid.World.Defense.Dangers[7].NextRaid==9,
            "海盗下次袭击受本期护送影响");
        Verify(guarded.World.Trades.Single(t=>t.Buyer==0) is {Ambush:-1,Arrival:10} &&
            guarded.Account.Money.Military==645 && guarded.World.Defense.Idle[1]==0,"护送与军费");
        Rejected(()=>cache.Run(baseGame with {Draft=CommandOrder(new("hire",0),new("escort",7))}));
        Rejected(()=>cache.Run(baseGame with {Draft=CommandOrder(new("hire",1),new("assault",7))}));
        var attack=CommandOrder(new("hire",1),new("hire",1),new("assault",7),new("hire",0),new("escort",5));
        var branch=new Simulation([..orders,attack,..Enumerable.Repeat(blank,12)],blank);
        var run=cache.Run(branch);
        Verify(run.Ledger[9].World.Defense.Dangers[7].SafeUntil==21 &&
            run.Ledger[9].Account.Money.Military==1960 && run.Ledger[11].World.Defense.Idle[1]==1 &&
            run.Ledger[12].World.Defense.Idle[0]==1 && !run.Ledger[19].World.Defense.Dangers[7].Raid &&
            run.Preview!.World.Defense.Dangers[7].SafeUntil<=run.Preview.Month,"攻寨、归队、保护期满");
        Verify(JsonSerializer.Serialize(branch.Replay())==JsonSerializer.Serialize(run),"军令可重演");
        var attacked=cache.Run(new([..orders,ship,blank,blank],blank));
        Verify(attacked.Ledger[10].Current.Received[0]==0 && attacked.Ledger[11].Current.Received[0]==86 &&
            attacked.Preview!.Current.Received[0]==0,"延误的货物只入库一次");
        var victory=run.Ledger[9].World.Defense;
        Verify(victory.Battles.Single() is {Won:true,Casualties:7,EnemyLoss:28} &&
            victory.Soldiers[1]==33 && victory.Camps[4].Strength==0 && run.Ledger[21].World.Defense.Camps[4].Strength==28,
            "攻寨胜利、伤亡、重建");
        var defeat=CommandOrder(new("hire",0),new("hire",0),new("assault",5));
        var beaten=cache.Run(baseGame with {Draft=defeat}).Preview!.World.Defense;
        Verify(beaten.Battles.Single() is {Won:false,EnemyLoss:20,Casualties:>0} && beaten.Camps[0].Strength==34 &&
           beaten.Dangers[5].SafeUntil==0 && beaten.Idle[0]==0,"攻寨失利双方减员");
        var convoy=CommandOrder(new("hire",1),new("hire",1),new("convoy",1,5,3));
        var escorted=cache.Run(baseGame with {Draft=convoy}).Preview!;
        Verify(escorted.World.Defense.Missions.Length==2 && escorted.World.Defense.Dangers[7].GuardUntil==12 &&
            escorted.World.Defense.Dangers[8].GuardUntil==12 && escorted.World.Trades.All(t=>t.Ambush is not (7 or 8)),
            "水路全程双向护送");
        Rejected(()=>cache.Run(baseGame with {Draft=CommandOrder(new("hire",1),new("convoy",1,5,3))}));
        var renewed=cache.Run(new([..orders,escort],CommandOrder(new("hire",1),new("convoy",1,5,3)))).Preview!.World.Defense;
        Verify(renewed.Missions.Length==2 && renewed.Missions.All(m=>m.Return==13),"共线路段续防且不重复派兵");
        var lost=cache.Run(baseGame with {Draft=Trade(new Deal(0,1,1,1))}).Preview!;
        Verify(lost.World.Trades.Single(t=>t.Buyer==0) is {Lost:1,Delivered:0} &&
            !lost.World.InTransit.Any(t=>t.Buyer==0) && lost.Current.Transit[0]==0,"全损货物不占用在途库存");
        var auto=blank with {Steward=2};
        var once=new Simulation([blank with {Steward=1}],blank).Replay();
        Verify(!once.Preview!.World.Delegating && once.Ledger[0].Contracts.Count(c=>c.Delegated)>1,"批量签约");
        var stop=cache.Run(new([auto,blank],blank with {Steward=0}));
        Verify(stop.Ledger[1].World.Delegating && !stop.Preview!.World.Delegating &&
            stop.Preview.Contracts.All(c=>c.Start<2),"停止委托仍履行旧约");
        var delegated=new World();
        int sales=0,purchases=0;
        for(int m=0;m<Town.Limit;m++)
        {
            var row=delegated.RunMonth(m,m==0?auto:blank);
            Verify(row.Account.Errors.Count==0 && row.After.Total>0,"贸易委托百年生存");
            sales+=row.World.Trades.Count(t=>t.Delegated&&t.Seller==0);
            purchases+=row.World.Trades.Count(t=>t.Delegated&&t.Buyer==0);
        }
        Console.WriteLine($"Delegated: {sales} sales, {purchases} purchases");
        Verify(sales>0 && purchases>0,"委托双向贸易");
    }

    public static void Run()
    {
        var normal=Orders.Default;
        CheckDefenseAndDelegation();
        var b=First(normal);
        foreach(int tax in new[]{0,10,15,20,25,30})
        {
            var r=First(normal with { Tax=tax });
            Verify(r.Account.Money.Tax==r.Sectors.Sum(x=>x.Taxable*tax/100),"实际征税");
            Console.WriteLine($"Tax {tax}% revenue {r.Account.Money.Tax} mood {r.Well.Happiness} efficiency {r.Well.Efficiency} births {r.Well.ExpectedBirths:F3}");
            if(tax>15) Verify(r.Well.Happiness<b.Well.Happiness && r.Well.ExpectedBirths<b.Well.ExpectedBirths,"高税代价");
        }
        var change=normal with {Tax=25};
        Rejected(()=>new Simulation([change],normal with {Tax=10}).Replay());
        Rejected(()=>new Simulation([Act(0)],Act(0)).Replay());
        var persistent=new Simulation([change,Act(0,5),normal,normal,normal,normal,normal,normal],Act(0)).Replay();
        Verify(persistent.Ledger[^1].Government.Tax==25 && persistent.Ledger[^1].Government.Active(0)
               && !persistent.Preview!.Government.Active(0) && persistent.Preview.Government.Active(5),"持续与废止");
        var subsidy=First(Act(0));
        Verify(subsidy.Sectors[0].Workers<=200 && subsidy.Sectors[0].Profit>b.Sectors[0].Profit &&
               subsidy.Account.Money.Subsidy>0,"补贴提高净利但不能突破岗位上限");
        Verify(Population.AllocateJobs(100,b.Sectors.Select(s=>s.Profit).ToArray())[0] <
               Population.AllocateJobs(100,subsidy.Sectors.Select(s=>s.Profit).ToArray())[0],"岗位充足时补贴吸引择业");
        CheckLandAndJobs();
        CheckPlayback();
        CheckRegionsAndForecast();
        Verify(First(Act(12)).Well.Happiness>b.Well.Happiness,"幸福提升");
        Verify(First(Act(10)).Well.Capacity==3200,"住房");
        Verify(Welfare.Growth(1200,2400,1)>Welfare.Growth(1100,2400,1) &&
               Welfare.Growth(1200,2400,1)>Welfare.Growth(1300,2400,1) && Welfare.Growth(2400,2400,1)==0,"承载力");
        var noTools=First(Trade(new Deal(3,260,0)));
        Verify(noTools.Sectors.All(x=>x.Production==0 && x.Tax==0 && x.OnDuty==0),"无工具不得生产");
        Verify(b.Sectors.All(x=>x.Wear>0)&&b.Account.Goods[3].Input==b.Sectors.Sum(x=>x.Wear),"各业用工具");
        var scarce=First(Trade(new Deal(1,360,0),new(2,540,0),new(3,259,0)));
        Verify(scarce.Sectors[3].Production==0,"无原料不得造工具");
        Rejected(()=>First(Trade(new Deal(1,1,1))));
        Rejected(()=>First(Trade(new Deal(0,1,1,7))));
        Rejected(()=>First(Trade(new Deal(1,1,0,2))));
        Verify(b.World.Trades.Any(t=>t.Buyer!=0 && t.Seller!=0),"AI 自主贸易");
        Verify(b.World.Trades.Length>0 && b.World.Trades.All(t=>t.Freight>0 && t.Arrival>0),"首月 AI 撮合");
        foreach(var a in b.World.Towns)
        foreach(var z in b.World.Towns.Where(t=>t!=a))
        {
            int next=a.Id;
            var route=Transport.Path(a.Id,z.Id);
            int distance=0;
            foreach(int key in route.Legs)
            {
                var leg=Transport.Map.Links[Math.Abs(key)-1];
                Verify(next==(key>0?leg.A:leg.B),"商路必须连续");
                next=key>0?leg.B:leg.A;
                distance+=leg.Km;
            }
            Verify(next==z.Id && route.Km==distance && route.Days>0,"路程与终点");
        }
        foreach(int a in Enumerable.Range(0,7))
        foreach(int z in Enumerable.Range(0,7))
        {
            var paths=Transport.Map.Options.Select(opt=>opt[a][z]).ToArray();
            Verify(paths[4].Water==0 && paths[1].Km==paths.Min(x=>x.Km) &&
                paths[2].Days==paths.Min(x=>x.Days) && paths[3].Rate==paths.Min(x=>x.Rate),"最短、最快、最低运费与陆运");
            foreach(int mid in Enumerable.Range(0,7))
                Verify(paths[1].Km<=Transport.Path(a,mid,1).Km+Transport.Path(mid,z,1).Km,"最短里程不可经中转缩短");
        }
        Verify(Transport.Path(1,0,3).Downstream>0 && Transport.Path(0,1,3).Upstream>0,"顺逆流");
        var overland=new Simulation([Trade(new Deal(0,100,6,1,Strategy:4))],normal).Replay();
        Verify(overland.Preview!.World.Trades.Single(t=>t.Buyer==0).Strategy==4 &&
            overland.Preview.Account.Money.Freight==(Transport.Path(1,0,4).Charge(0,100)+1)/2,"合约沿用选定路径");
        var invitation=b.World.Requests.First(o=>o.Deal.Months>1);
        var yes=Trade(invitation.Deal);
        var no=normal with {Declined=[invitation.Id]};
        var accepted=First(yes);
        Verify(accepted.Account.Errors.Count==0 && accepted.World.Trades.Count(t=>t.Request==invitation.Id)==1 &&
               accepted.Account.Money.Trade==-invitation.Deal.Quantity*invitation.Price,"同意后成交一次");
        var term=new Simulation([yes,normal,normal,normal,normal,normal],normal).Replay();
        Verify(term.Ledger.All(r=>r.Contracts.Single().Price==invitation.Price &&
            r.World.Trades.Count(t=>t.Request==invitation.Id)==1) &&
            term.Preview!.Contracts.Length==0,"应邀长约每期发运一次，到期停止");
        Rejected(()=>First(Trade(invitation.Deal with {Months=1})));
        Verify(First(no).World.Trades.SequenceEqual(b.World.Trades) && b.Account.Money.Trade==0,"拒绝或不回复不扣款");
        Rejected(()=>First(yes with {Declined=no.Declined}));
        Rejected(()=>First(Trade(invitation.Deal,invitation.Deal)));
        Rejected(()=>First(Trade(invitation.Deal with {Quantity=invitation.Deal.Quantity+1})));
        Rejected(()=>new Simulation([normal],yes).Replay());
        var grain=b.World.Towns[1];
        var bought=First(Trade(new Deal(0,100,1,1)));
        var routeHome=Transport.Path(1,0);
        int fee=routeHome.Charge(0,100);
        Verify(bought.Account.Money.Trade==-100*grain.Ask[0] && bought.Current.Stock[0]==2400 &&
               bought.Current.Transit[0]==100 && bought.Account.Money.Freight==(fee+1)/2 &&
               bought.World.Towns[1].Stock[0]==grain.Stock[0]-100 &&
               bought.World.Towns[1].Gold==grain.Gold+100*grain.Ask[0]-fee/2,"发货扣库、在途与运费");
        Verify(First(Trade(new Deal(0,grain.Supply[0],1,1),new(0,1,1,1))).Account.Errors.Count==1,
               "不可重复卖出同一批库存");
        Verify(First(Trade(new Deal(0,-2401,1,2))).Account.Errors.Any() &&
               First(Trade(new Deal(0,5000,1,1))).Account.Errors.Any(),"拒绝超卖与透支");
        int affordable=routeHome.Affordable(0,grain.Ask[0],18000,100000);
        Verify(affordable*grain.Ask[0]+(routeHome.Charge(0,affordable)+1)/2<=18000 &&
               (affordable+1)*grain.Ask[0]+(routeHome.Charge(0,affordable+1)+1)/2>18000,"运费约束购买力");
        var buy=Trade(new Deal(0,100,6,1),invitation.Deal);
        var spot=Trade(new Deal(0,50,1,1));
        var sim=new Simulation([buy,spot,normal,normal,normal,normal],normal);
        var exchange=sim.Replay();
        Verify(exchange.Ledger[0].Current.Gold==18000-exchange.Ledger[0].Contracts.Sum(c=>c.Paid)-exchange.Ledger[0].Account.Money.Freight,"签约扣费");
        Verify(exchange.Ledger[1].Account.Goods[0].Received==100 && exchange.Ledger[2].Account.Goods[0].Received==150,"现货并行、到货一次");
        Verify(exchange.Lifetime!.ContractExpense==exchange.Ledger.Sum(x=>x.Contracts[0].Paid) &&
               exchange.Lifetime.ContractIncome==-exchange.Ledger.Take(6).Sum(x=>x.Contracts[1].Paid) &&
               exchange.Preview!.Contracts.Length==0 && exchange.Preview.Account.Goods[0].Received==100,"合同到期后末批到货");
        Rejected(()=>new Simulation([buy,buy],normal).Replay());
        Verify(JsonSerializer.Serialize(sim.Replay())==JsonSerializer.Serialize(exchange),"固定种子");
        Verify(Mortality.Survivors(1000,1439,new Random(1),true)==0,"120 岁上限");
        foreach(int age in new[]{0,10,40,65,80,95})
        {
            int left=100000;
            Random rng=new(42);
            for(int m=0;m<12;m++) left=Mortality.Survivors(left,age*12+m,rng,false);
            double expected=1-Math.Pow(1-Mortality.Monthly[age],12);
            Verify(Math.Abs(1-left/100000d-expected)<5*Math.Sqrt(expected*(1-expected)/100000),"自然死亡率");
        }
        var population = new Population();
        int initial = population.Count().Total;
        Verify(population.Hunger(19)==0 && population.Hunger(0)==0 &&
               population.Hunger(1)==1 && population.Count().Total==initial-1,"饥荒死亡按月结转");
        var famine = First(Trade(new(0,2400,0),new(3,260,0)));
        Verify(famine.Account.Goods[0].Lack==famine.Account.Goods[0].Need &&
               famine.HungerDeaths==famine.Account.Goods[0].Lack/20 &&
               famine.Changes.Natural==b.Changes.Natural &&
               famine.After.Total==b.After.Total-famine.HungerDeaths,"当月消费后扣除饥荒死亡");
        var varied=Enumerable.Repeat(normal,12).ToArray();
        var seededA=new Simulation(varied,normal,1).Replay();
        var seededB=new Simulation(varied,normal,2).Replay();
        Verify(!seededA.Ledger.Select(r=>r.Changes.Natural).SequenceEqual(seededB.Ledger.Select(r=>r.Changes.Natural)),"随机序列");
        var starving=new Simulation([Trade(new(0,2400,0),new(3,260,0))],normal).Replay();
        Verify(starving.Ledger[0].HungerDeaths>0 && starving.Preview!.Well.SupplyPenalty>0,"缺粮反馈");
        var exhausted=new Simulation([Trade(new(3,260,0),new(3,40,1,4))],normal).Replay();
        Verify(exhausted.Ledger[0].Sectors.All(x=>x.Production==0) &&
               exhausted.Preview!.Sectors.Any(s=>s.Production>0),"在途工具不得提前开工");
        var shortage=new Simulation([Trade(new(3,-10,6,3),new(3,250,0))],normal).Replay().Preview!;
        Verify(shortage.Contracts.Single().Filled==0 && shortage.Account.Money.Trade==0,"合同缺货不凭空补货");
        var commands=Enumerable.Repeat(normal,Town.Limit).ToArray();
        commands[0]=Act(9,11) with { Builds=[new(Tile(27),8)] };
        var game=new Simulation(commands,normal).Replay();
        Verify(game.Preview==null && game.Years.Length==100,"终局");
        Verify(game.Years[0].To == 11 && game.Lifetime!.Born == game.Years.Sum(y=>y.Born),"年度归集");
        Verify(game.Lifetime!.Money.Trade==game.Ledger.Sum(x=>x.Account.Money.Trade),"累计交易");
        Verify(game.Lifetime.Natural==game.Lifetime.DeathsByAge.Sum(),"死亡年龄");
        Verify(game.Ledger[0].Before.Total==1200 && game.InitialAges.Sum()==1200,"人口初始");
        foreach(var ledger in new[]{game.Ledger,exchange.Ledger})
        foreach(var r in ledger)
        {
            var towns=r.World.Towns;
            Verify(towns.Sum(t=>t.Freight)==r.World.Trades.Sum(t=>t.Freight),"运费全额退出七镇");
            Verify(towns.Length==7 && towns.Sum(t=>t.NetTrade)==0,"七镇贸易金守恒");
            foreach(var t in towns)
            {
                var incoming=r.World.Trades.Where(x=>x.Buyer==t.Id).ToArray();
                var outgoing=r.World.Trades.Where(x=>x.Seller==t.Id).ToArray();
                Verify(t.NetTrade==outgoing.Sum(x=>x.Value)-incoming.Sum(x=>x.Value),"逐镇货款对账");
                var previous=r.Month==0?null:ledger[r.Month-1].World.Towns[t.Id];
                Verify((previous?.EndGold??18000)+t.NetTrade-t.Freight==t.Gold,"跨月货款");
                for(int i=0;i<Market.Count;i++)
                {
                    Verify(t.NetGoods[i]==t.Received[i]-
                           outgoing.Where(x=>x.Item==i).Sum(x=>x.Quantity),"逐镇进出口对账");
                    Verify(t.EndStock[i]>=0 && t.Stock[i]+t.Output[i]-t.Used[i]-
                           t.Construction[i]==t.EndStock[i],"各镇结存");
                    int start=previous?.EndStock[i]??World.Places[t.Id].Initial[i];
                    Verify(start+t.Received[i]-t.Sent[i]-t.StorageChange[i]==t.Stock[i],"跨月库存");
                    Verify((previous?.Transit[i]??0)+incoming.Where(x=>x.Item==i).Sum(x=>x.Quantity)
                        ==t.Transit[i]+t.Received[i]+incoming.Where(x=>x.Item==i).Sum(x=>x.Lost),"在途、货损和实收连续性");
                    Verify(t.Received[i]==r.World.Arrivals.Where(x=>x.Buyer==t.Id && x.Item==i && x.Arrival==r.Month).Sum(x=>x.Delivered),"到货日");
                    Verify(t.Freight==incoming.Sum(x=>x.BuyerFee)+outgoing.Sum(x=>x.SellerFee),"运费对账");
                }
            }
            var d=r.Development;
            Verify(d.Adults+d.Children==d.Arrivals && d.Adults<=d.Vacancies &&
                (d.Arrivals==0 || r.After.Total<=r.Well.Capacity) &&
                r.After.Unemployed<=r.Changes.Unemployed+d.Adults,"月末迁入受岗位住房约束");
            if(r.Month>0)
            {
                var last=ledger[r.Month-1];
                var stock=last.Land.Resources;
                var closing=stock.Harvest(last.Sectors,last.Government.Active(16));
                Verify(r.Land.Resources==closing && closing.Timber==stock.Timber-last.Sectors[2].Production+closing.Regrowth,
                    "矿藏、采伐与恢复跨月连续");
            }
            Verify(r.Ages.Sum()==r.After.Total && r.Ages.Take(16).Sum()==r.After.Children &&
                r.Ages.Skip(60).Sum()==r.After.Elderly, "分龄对账");
            Verify(r.Before.Total+r.Changes.Born-r.Changes.Natural-r.HungerDeaths+r.Development.Arrivals==r.After.Total,"人口");
            Verify(r.Changes.Chosen.Select((v,k)=>v<=r.Changes.Openings[k]).All(x=>x) &&
                   r.Changes.Chosen.Sum()==Math.Min(r.Changes.Applicants,r.Changes.Openings.Sum()) &&
                   r.Changes.YoungHires.Sum()==Math.Min(r.Changes.Adults,r.Changes.Openings.Sum()),
                   "全部空岗先录用新成年人，再由失业者补满");
            Verify(r.Changes.Chosen.Sum()+r.Changes.Unemployed==r.Changes.Applicants+r.Changes.Displaced,"就业");
            Verify(r.Sectors.Select((s,i)=>s.Workers<=r.Land.Jobs[i] && s.OnDuty<=s.Workers).All(ok=>ok) &&
                   r.After.Working==r.After.Jobs.Sum()+r.After.Unemployed &&
                   r.Sectors.Sum(s=>s.Workers)+r.Changes.Unemployed==r.Before.Working-r.Changes.Retired+
                   r.Changes.Adults-r.Changes.DeathsByAge[16..60].Sum(),"岗位和适龄人口");
            for(int k=0;k<Market.Count;k++){
                var g=r.Account.Goods[k];
                Verify(g.Input==r.Sectors.Sum(s=>s.Inputs![k]+(k==3?s.Wear:0)),"配方与工具耗用");
                Verify(r.Sectors[k].Realized<=g.Used+g.Input+g.Construction+g.Sent && g.Made<=r.Sectors[k].Limit,"库存和税基约束");
                if(Market.Recipes.TryGetValue(k,out var recipe))
                    Verify(recipe.Ingredients.Select((q,j)=>q*((g.Made+recipe.Batch-1)/recipe.Batch)==r.Sectors[k].Inputs![j]).All(x=>x),"投料比例");
            }
            var budget=r.Account.Money;
            Verify(budget.Start+budget.Tax-budget.Subsidy-budget.Upkeep-budget.Relief+budget.Trade-budget.Freight-budget.Programs-budget.Interest-budget.Construction-budget.Maintenance-budget.Military==budget.End,"财政");
            foreach(var g in r.Account.Goods)
                Verify(g.Start+g.Reserve+g.Made+g.Trade==g.End+g.Stored+g.Used+g.Input+g.Construction &&
                       g.Need==g.Used+g.Lack && g.End>=0 && g.Stored>=0,"物资");
        }
        int runs=int.TryParse(Environment.GetEnvironmentVariable("TOWN_STRESS"),out int extra)?Math.Clamp(extra,0,200):0;
        foreach(int seed in new[]{171,2,92817,1027}.Concat(Enumerable.Range(1000,runs).Where(seed=>seed!=1027)))
        {
            var world=new World(seed);
            var production=new int[7,Market.Count];
            var shipped=new int[7,Market.Count];
            int count=0,lowest=int.MaxValue,hunger=0,builds=0,locks=0,lowestPop=int.MaxValue;
            for(int i=0;i<Town.Limit;i++)
            {
                var r=world.RunMonth(i,normal);
                count+=r.World.Trades.Length;
                foreach(var t in r.World.Towns)
                    for(int k=0;k<Market.Count;k++){
                        production[t.Id,k]+=t.Output[k];
                        shipped[t.Id,k]+=t.Sent[k];
                    }
                if(i==Town.Limit-1)
                {
                    var maps=new[]{world.Map}.Concat(world.Others).ToArray();
                    for(int id=0;id<7;id++){
                        var res=maps[id].Resources;
                        Verify(res.IronMax-res.Iron==production[id,1] && res.CoalMax-res.Coal==production[id,6] &&
                            res.Iron>=0 && res.Coal>=0 && res.Timber>=0 && res.Timber<=res.TimberMax,"百年开采总量守恒");
                    }
                    if(seed==171)Verify(Enumerable.Range(0,Market.Count).All(k=>Enumerable.Range(1,6).Sum(id=>shipped[id,k])>0)
                        && shipped[2,1]>0 && shipped[3,2]>0 && shipped[1,0]>0 && shipped[4,3]>0,"八类商品与区域出口");
                }
                var ai=r.World.Towns.Skip(1);
                lowest=Math.Min(lowest,ai.Min(t=>t.EndGold));
                lowestPop=Math.Min(lowestPop,ai.Min(t=>t.EndPopulation));
                hunger+=ai.Sum(t=>t.HungerDeaths);
                builds+=ai.Count(t=>t.Construction.Sum()>0);
                locks+=r.World.Trades.Count(t=>t.Contract);
                Verify(ai.All(t=>t.EndPopulation>0),$"种子 {seed} 第 {i+1} 月出现无人镇");
                if(seed is 171 or 2 or 92817 or 1027)
                    Verify(lowest>=0,$"种子 {seed} 第 {i+1} 月自治镇出现负债，最低 {lowest} 金");
                if(i==Town.Limit-1)Verify(ai.All(t=>t.EndPopulation>1200) && locks>0 && builds>0 && count>locks,"自治镇建设、长约与现货");
                if(i==Town.Limit-1)Console.WriteLine($"seed {seed} {count} trades, {locks} long, {builds} builds, {hunger} hunger, min {lowest}, minPop {lowestPop}, final {r.World.Towns.Skip(1).Min(t=>t.EndPopulation)}");
            }
        }
        var sea=new World(171,true);
        for(int month=0;month<Town.Limit;month++)
        {
            var auto=sea.RunMonth(month,normal);
            Verify(auto.World.Towns.All(t=>t.EndPopulation>0&&t.HungerDeaths==0&&t.EndGold>=0)
                && auto.World.Requests.Length==0 && auto.Account.Errors.Count==0,"看海百年七镇生存");
        }
        Console.WriteLine($"PASS: 1200 months, {game.Lifetime.Natural} natural deaths, {game.Ledger[^1].After.Total} residents");
    }
}

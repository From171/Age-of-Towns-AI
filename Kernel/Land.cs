namespace TownAI;

// 地块与月份从 0 开始。类型 0..7 与行业顺序一致，8 为住宅，9 为镇公所，10 建工所，11 兵营，12 船坞，-1 为空地。
public record BuildOrder(int Plot, int Kind);
public record Blueprint(string Name, int Gold, int Wood, int Ore, int Months, int Jobs=0);
public record Project(int Plot, int Kind, int Level, int Start, int Finish, int Gold, int Wood, int Ore);
public record Plot(int Id, int Unlock, int Soil, bool Water, int Ore, int Trees, int Kind, int Level,int Coal=0)
{
    // 每级提供的全镇行业生产率百分点，或住宅容纳人数。0 代表资源条件不满足。
    public int[] Yield => [6+4*Soil+(Water?6:0), Ore==0?0:4+6*Ore, Trees==0?0:5+5*Trees, 10,7+Soil+(Water?3:0),10,Coal==0?0:6+Coal*4,10,200];
}
public record LandReport(int Size, int[] Jobs, int[] Productivity, int Housing, Project[] Started, Project[] Finished,int Maintenance,Endowment Resources)
{
    public int Gold => Started.Sum(p=>p.Gold);
    public int Wood => Started.Sum(p=>p.Wood);
    public int Ore => Started.Sum(p=>p.Ore);
    public int[] Materials => [0,Ore,Wood,0,0,0,0,0];
}
public record Building(int Plot,int Jobs,int Workers,int OnDuty,int Production);
public record TownMap(int Side, int Peak, Plot[] Plots, Project[] Projects, Blueprint[] Plans, int MaxLevel, Building[] Buildings,Region Region, Endowment Resources,Construction Office);
public record Construction(int Slots,int Grade,int Speed,int NextStart,int NextSpeed);

public sealed class Land
{
    const int MaxLevel=3;
    public const int HomeSide=21;
    readonly int Side;
    static readonly Blueprint[] Plans = [
        new("农场",600,30,0,2,50), new("矿山",1200,55,20,3,20),
        new("伐木场",700,25,10,2,23), new("工具坊",1500,60,50,3,29),
        new("亚麻田",550,25,0,2,18), new("织衣坊",950,45,10,2,18),
        new("煤矿",1100,50,15,3,21), new("铸器坊",1250,50,30,3,16),
        new("住宅",900,50,10,2), new("拆除",150,0,0,1), new("建工所",1800,90,40,3),
        new("兵营",1440,65,30,3),new("船坞",1920,90,35,3)
    ];
    readonly Plot[] plots;
    readonly List<Project> projects=[];
    int peak;
    readonly Region region;
    Endowment resources;
    public void Harvest(Market.Sector[] production,bool nursery)=>resources=resources.Harvest(production,nursery);

    Land(Land source)
    {
        Side=source.Side;region=source.region;resources=source.resources;
        currentMonth=source.currentMonth;peak=source.peak;
        plots=source.plots.ToArray();
        projects.AddRange(source.projects);
    }
    internal Land Fork()=>new(this);

    public Land(int seed,int side=HomeSide,int zone=0)
    {
        Side=side;region=Region.All[zone];
        var rng=new Random(seed ^ 0x47ac);
        plots=new Plot[side*side];
        int rank=0, mid=side/2;
        foreach(int id in Enumerable.Range(0,plots.Length).OrderBy(i=>
            Math.Max(Math.Abs(i%side-mid),Math.Abs(i/side-mid))))
        {
            int x=id%side-mid,y=id/side-mid;
            int unlock=rank<49?0:1210+(rank-49)*20;
            rank++;
            bool water=x==-2 || (x==-1 && y<0);
            int kind=(x,y) switch {
                (-1,0) or (2,0)=>0, (0,-1) or (0,-2)=>1,
                (1,0) or (-2,0)=>2, (0,1) or (0,2)=>3,(-3,-1) or (2,1)=>4, (-1,2) or (2,2)=>5,
                (-2,-2) or (2,-2)=>6, (-2,2) or (1,2)=>7,(0,0)=>9,_=>-1
            };
            plots[id]=new(id,unlock,1,water,0,0,kind,kind<0?0:kind==9?1:2);
        }
        region.Generate(plots,Side,rng,zone);
        resources=Endowment.Survey(plots);
    }

    // 全镇共用生产率。按岗位分配就业，按就业分配实际开工，再按开工人数分摊实产。
    // 使用累计值之差，确保每级合计都与结算行一致，不会把舍入余数丢掉。
    public TownMap Snapshot(Market.Sector[] sectors)
    {
        List<Building> buildings=[];
        for(int k=0;k<Market.Count;k++)
        {
            var sector=sectors[k];
            int total=plots.Where(p=>p.Kind==k).Sum(p=>p.Level)*Plans[k].Jobs;
            int capacity=0,workers=0,active=0,made=0;
            foreach(var tile in plots.Where(p=>p.Kind==k))
            {
                int jobs=tile.Level*Plans[k].Jobs;
                capacity+=jobs;
                int w=sector.Workers*capacity/total;
                int a=sector.OnDuty*w/Math.Max(1,sector.Workers);
                int q=(int)((long)sector.Production*a/Math.Max(1,sector.OnDuty));
                buildings.Add(new(tile.Id,jobs,w-workers,a-active,q-made));
                (workers,active,made)=(w,a,q);
            }
        }
        return new(Side,peak,plots.ToArray(),projects.ToArray(),Plans,MaxLevel,buildings.ToArray(),region,resources,Schedule(currentMonth));
    }

    public IEnumerable<Plot> Available=>plots.Where(t=>t.Unlock<=peak && !projects.Any(p=>p.Plot==t.Id));
    public int Capacity(int kind)=>plots.Where(t=>t.Kind==kind).Sum(t=>t.Level)*2;
    public bool UnderConstruction=>projects.Count>0;
    public static Blueprint Plan(int kind)=>Plans[kind<0?9:kind];

    public LandReport Begin(int month,int population,BuildOrder[] orders)
    {
        currentMonth=month;
        peak=Math.Max(peak,population);
        var finished=projects.Where(p=>p.Finish==month).ToArray();
        foreach(var p in finished)
        {
            plots[p.Plot]=plots[p.Plot] with {Kind=p.Kind,Level=p.Level};
            projects.Remove(p);
        }
        var started=Start(month,orders);
        int[] effects=new int[Market.Count+1];
        foreach(var t in plots.Where(t=>t.Kind is >=0 and <=Market.Count))
            effects[t.Kind]+=t.Yield[t.Kind]*t.Level;
        // 各业有生产设施才可开工。基础 60%，开局两座二级建筑再提供 40 个百分点。
        // 新产业可迅速形成规模，超过 4 级后按平均地块质量计入，避免产能随建筑数平方增长。
        int[] levels=new int[Market.Count+1];
        foreach(var t in plots)if(t.Kind>=0&&t.Kind<=Market.Count)levels[t.Kind]+=t.Level;
        int[] productivity=effects[..Market.Count].Select((v,k)=>v==0?0:60+
            (levels[k]<=4?v:4*v/levels[k]+Math.Min(38,(levels[k]-4)*5))).ToArray();
        int maintenance=levels.Select((n,k)=>n*(Plans[k].Gold/120)).Sum()+plots.Where(t=>t.Kind>=10).Sum(t=>t.Level*(Plans[t.Kind].Gold/120));
        var jobs=Enumerable.Range(0,Market.Count).Select(i=>Plans[i].Jobs*plots.Where(t=>t.Kind==i).Sum(t=>t.Level)).ToArray();
        return new(plots.Count(t=>t.Unlock<=peak),jobs,productivity,effects[Market.Count],started,finished,maintenance,resources);
    }

    int currentMonth;
    // 排期按下单顺序冻结。建工所在完工后增加并发数，最高等级决定新项目用时。
    // 拆除占用一支队伍，完成时同时释放该队伍并扣一个名额，不挤占其他在建项目。
    Construction Schedule(int month)
    {
        var offices=plots.Where(t=>t.Kind==10).ToDictionary(t=>t.Id,t=>t.Level);
        int Speed()=>60+20*offices.Values.DefaultIfEmpty().Max();
        int slots=2+offices.Count,grade=offices.Values.DefaultIfEmpty().Max(),speed=Speed();
        int next=projects.Count==0?month:Math.Max(month,projects[^1].Start);
        int pending=projects.Count;
        foreach(var group in projects.GroupBy(p=>p.Finish).OrderBy(g=>g.Key))
        {
            if(group.Key>next && pending<2+offices.Count)break;
            next=Math.Max(next,group.Key);
            foreach(var p in group)
            {
                pending--;
                if(p.Kind==10)offices[p.Plot]=p.Level;
                if(p.Kind<0)offices.Remove(p.Plot);
            }
        }
        return new(slots,grade,speed,next,Speed());
    }

    public Project[] Start(int month,BuildOrder[] orders)
    {
        var started=new List<Project>();
        foreach(var order in orders)
        {
            if(order is null || order.Plot<0 || order.Plot>=plots.Length || order.Kind is <-1 or 9 or >12)
                throw new ArgumentException("无效的地块或建筑。");
            var tile=plots[order.Plot];
            int kind=order.Kind;
            if(tile.Unlock>peak || tile.Kind==9 || projects.Any(p=>p.Plot==tile.Id))
                throw new ArgumentException("地块未开放、已占用或正在施工。");
            if(kind==-1 ? tile.Kind<0 : (tile.Kind>=0 && tile.Kind!=kind) || tile.Level>=MaxLevel || kind<10 && tile.Yield[kind]==0 || kind==12 && !tile.Water)
                throw new ArgumentException("地块资源或建筑等级不满足要求。");
            if(kind==1 && resources.Iron==0 || kind==6 && resources.Coal==0)
                throw new ArgumentException("当地矿藏已枯竭。");
            var plan=Plans[kind<0?9:kind];
            int level=kind<0?0:tile.Level+1, factor=Math.Max(1,level);
            var schedule=Schedule(month);
            int finish=schedule.NextStart+(kind<0?1:((plan.Months+factor-1)*100+schedule.NextSpeed-1)/schedule.NextSpeed);
            if(finish>=Town.Limit)throw new ArgumentException("剩余月份不足以完工。");
            var job=new Project(tile.Id,kind,level,schedule.NextStart,finish,plan.Gold*factor,plan.Wood*factor,plan.Ore*factor);
            projects.Add(job);
            started.Add(job);
        }
        return started.ToArray();
    }

    // 每次推演均先做交易，再扣已开工项目的费用。玩家可先从市场买料再开工。
    public static Exchange.Settlement Pay(Exchange.Settlement market,LandReport land)
    {
        if(land.Started.Length==0)return market;
        if(market.Gold<land.Gold || market.Stock[1]<land.Ore || market.Stock[2]<land.Wood)
            throw new ArgumentException("开工资金或矿木不足，请保留已开工项目所需物资。");
        var stock=market.Stock.ToArray();
        stock[1]-=land.Ore;
        stock[2]-=land.Wood;
        return market with {Stock=stock,Gold=market.Gold-land.Gold};
    }
}

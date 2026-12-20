namespace TownAI;

// 地质预算固定，种子只改变矿带、林地的位置。每 100 格的覆盖率与品位分别决定数量和质量。
public record Region(string Name,string Feature,int Fertile,int Woods,int Iron,int Coal,int ForestGrade,int OreGrade,int CoalGrade)
{
    public static readonly Region[] All=[
        new("河谷冲积地","河网密集，良田与零散浅矿并存",46,24,8,9,2,2,2),
        new("金穗平原","沃野与灌渠，缺铁缺煤",82,12,0,0,1,0,0),
        new("北境山脉","富铁矿脉与露天煤层，耕地稀少",12,13,49,30,1,3,3),
        new("苍松林海","高产针叶林，林下有窄煤带，无铁矿",22,78,0,12,3,0,2),
        new("白帆河口","港口工坊与河滩林，冶炼依赖进口",29,19,0,0,2,0,0),
        new("南溪湿地","临水麻田和阔叶林，缺铁缺煤",62,39,0,0,2,0,0),
        new("石桥丘陵","煤田密集，伴生铁脉，器皿产区",18,17,27,51,1,3,3)
    ];

    public void Generate(Plot[] plots,int side,Random rng,int region)
    {
        int mid=side/2;
        int X(int id)=>id%side-mid;
        int Y(int id)=>id/side-mid;
        // 地块边长 8 图幅单位。以城镇为中心，在同一坐标系下判断是否临近河道。
        var place=World.Places[region];
        bool River(int id)
        {
            double x=place.X+X(id)*Transport.PlotSpan,y=place.Y+Y(id)*Transport.PlotSpan;
            foreach(var e in Transport.Map.Links)
            {
                if(!e.Water)continue;
                for(int j=1;j<e.Points.Length;j++)
                {
                    var a=e.Points[j-1];var b=e.Points[j];
                    double dx=b[0]-a[0],dy=b[1]-a[1];
                    double along=Math.Clamp(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy),0,1);
                    if(Math.Pow(x-a[0]-dx*along,2)+Math.Pow(y-a[1]-dy*along,2)<=28)return true;
                }
            }
            return false;
        }
        // 开局设施必须坐落在对应资源上；缺矿的矿场改为本地产业。
        for(int i=0;i<plots.Length;i++)
        {
            var t=plots[i];
            int kind=t.Kind;
            if(kind==1 && Iron==0 || kind==6 && Coal==0)
                kind=region switch {1=>0,3=>2,4=>3,5=>t.Kind==1?4:5,_=>kind};
            bool water=River(i) || region switch {
                1=>Math.Abs(Y(i)+X(i)*.4)<1.3, 5=>Math.Abs(X(i)-Math.Sin(Y(i)*.7)*2)<2.2,
                4=>Math.Abs(Y(i))<2, 0=>t.Water || Math.Abs(Y(i)-.3*X(i))<.7&&Math.Abs(X(i))>3,
                _=>false};
            plots[i]=t with {Kind=kind,Water=water,Soil=1,Ore=0,Trees=0,Coal=0};
        }
        foreach(int k in new[]{0,1,2,6})
        {
            int pct=k switch {0=>Fertile,1=>Iron,2=>Woods,_=>Coal};
            int grade=k switch {0=>3,1=>OreGrade,2=>ForestGrade,_=>CoalGrade};
            int n=(pct*plots.Length+50)/100;
            double angle=rng.NextDouble()*Math.PI,phase=rng.NextDouble()*6;
            double Score(Plot t)
            {
                int x=X(t.Id),y=Y(t.Id);
                if(t.Kind==k || region==0 && (x,y,k) is (-1,-1,0) or (1,-1,1) or (-1,1,2))return 100;
                if(t.Kind==9 || region==0 && (x,y,k)==(-1,-1,1))return -100;
                double d=x*Math.Cos(angle)+y*Math.Sin(angle)+2*Math.Sin(phase+y*.6);
                return (k==0 && t.Water?4:0)+Math.Cos(d*.63+phase)*2+Math.Sin(x*.55+phase)+rng.NextDouble()*2;
            }
            var ranked=plots.OrderByDescending(Score).Take(n).ToArray();
            for(int i=0;i<n;i++)
            {
                var t=ranked[i];
                int q=Math.Max(1,grade-(i>=n*2/3?1:0));
                if(region==0 && t.Kind==k)q=1;
                if(region==0 && (X(t.Id),Y(t.Id),k) is (1,-1,1) or (-1,1,2))q=3;
                plots[t.Id]=k switch {0=>t with {Soil=q},1=>t with {Ore=q},2=>t with {Trees=q},_=>t with {Coal=q}};
            }
        }
        if(region==0)
            for(int i=0;i<plots.Length;i++)
            {
                var t=plots[i];
                if(t.Kind is 0 or 4)plots[i]=t with {Soil=t.Kind==0?1:3};
            }
    }
}

// 地区共用矿藏，矿井决定每月采掘能力。库存与未开采资源分账，拆建不重置余量。
public record Endowment(int Iron,int Coal,int Timber,int TimberMax,int IronMax,int CoalMax,int Regrowth=0)
{
    public static Endowment Survey(Plot[] plots)
    {
        // 储量以百年开采为尺度。超过 64 品位点的密集矿带共用深部矿体，
        // 延伸段每点只计浅层的 1/4，避免每个露头都被当作一整座矿山。
        static int Vein(int grade,int units)=>(Math.Min(64,grade)*4+Math.Max(0,grade-64))*units/4;
        int iron=Vein(plots.Sum(t=>t.Ore),31000),coal=Vein(plots.Sum(t=>t.Coal),63000);
        int wood=plots.Sum(t=>t.Trees)*380;
        return new(iron,coal,wood,wood,iron,coal);
    }
    public int[] Depleted(Market.Sector[] production)
    {
        List<int> items=[];
        if(Iron>0 && production[1].Production==Iron)items.Add(1);
        if(Coal>0 && production[6].Production==Coal)items.Add(6);
        // 当月采尽，月底的再生量仍可在下月使用。
        if(Timber>0 && production[2].Production==Timber && Timber>Regrowth)items.Add(2);
        return items.ToArray();
    }
    public int MonthlyGrowth(bool nursery)=>TimberMax/(nursery?18:42);
    public Endowment Harvest(Market.Sector[] sectors,bool nursery)
    {
        if(sectors[1].Production>Iron || sectors[6].Production>Coal || sectors[2].Production>Timber)
            throw new InvalidOperationException("开采量超过剩余资源。");
        int wood=Timber-sectors[2].Production;
        int growth=Math.Min(TimberMax-wood,MonthlyGrowth(nursery));
        return this with {Iron=Iron-sectors[1].Production,Coal=Coal-sectors[6].Production,
            Timber=wood+growth,Regrowth=growth};
    }
}

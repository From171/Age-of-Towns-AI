namespace TownAI;

// 线路坐标为地图图幅单位，每单位 0.6 千米。同一份折线用于绘图、路径搜索、计时和计费。
public static class Transport
{
    public const int PlotSpan=8;
    public record Link(int A,int B,bool Water,int[][] Points,int Km);
    public record Route(int[] Legs,int Road,int Water,int Upstream=0,int Transfers=0)
    {
        public int Km=>Road+Water;
        public int Downstream=>Water-Upstream;
        public int Days=>Legs.Length==0?0:2+(Road+14)/15+(Downstream+29)/30+(Upstream+19)/20+Transfers*2;
        public int Months=>(Days+29)/30;
        public int Rate=>3*Road+Water+Upstream+Transfers*30;
        public int Charge(int item,int n)=>n==0?0:4+(int)(((long)Rate*Weights[item]*n+9999)/10000);
        public int Affordable(int item,int price,int gold,int limit)
        {
            int low=0,high=Math.Min(Math.Max(0,gold)/price,limit);
            while(low<high)
            {
                int mid=(low+high+1)/2;
                if(mid*price+(Charge(item,mid)+1)/2<=gold)low=mid;else high=mid-1;
            }
            return low;
        }
    }
    public record Network(Link[] Links,Route[][] Routes,int[] Weights,Route[][][] Options,int TileSpan);
    static readonly int[] Weights=[4,15,12,7,5,3,12,8];
    public static readonly Network Map=Build();
    public static Route Path(int a,int b,int strategy=0)=>Map.Options[strategy][a][b];
    static Network Build()
    {
        var places=World.Places;
        int n=places.Length;
        List<Link> links=[];
        void Add(int a,int b,bool water,params int[][] via)
        {
            int[] At(int i)=>[places[i].X,places[i].Y];
            int[][] pts=[At(a),..via,At(b)];
            double length=0;
            for(int k=1;k<pts.Length;k++)
                length+=Math.Sqrt(Math.Pow(pts[k][0]-pts[k-1][0],2)+Math.Pow(pts[k][1]-pts[k-1][1],2));
            links.Add(new(a,b,water,pts,(int)Math.Round(length*.6)));
        }
        Add(6,2,false,[338,313],[375,261],[457,263],[497,228]);
        Add(2,3,false,[610,204],[670,236],[748,217],[795,178],[888,169],[955,212]);
        Add(3,4,false,[1083,246],[1110,300],[1168,340],[1172,419]);
        Add(6,1,false,[311,408],[351,453],[333,516],[375,550]);
        Add(6,0,false,[420,352],[475,398],[560,395],[629,441],[691,421]);
        Add(2,0,false,[559,278],[636,301],[658,361],[714,372]);
        Add(0,3,false,[805,371],[863,355],[902,301],[980,283]);
        Add(1,0,true,[465,557],[531,568],[611,537],[655,483],[716,475]);
        Add(0,5,true,[830,453],[841,538],[812,579],[843,632]);
        Add(5,4,true,[958,637],[1024,587],[1102,591],[1157,531]);
        Add(1,5,false,[479,666],[594,659],[663,701],[769,689],[810,661]);
        Add(0,4,false,[833,418],[915,435],[977,414],[1034,427],[1093,472],[1168,458]);
        // 增设南北岸陆路，使河港也能选纯陆运。水路 A 到 B 为顺流，反向需逆流牵引。
        Add(1,0,false,[466,587],[553,599],[642,552],[700,489]);
        Add(0,5,false,[786,500],[781,569],[813,623]);
        Add(5,4,false,[967,668],[1058,636],[1157,573]);
        // 七镇固定小图，启动时一次枚举无环路径。按整条路径核算换装与分段天数，
        // 避免把到达同一港口但运输方式不同的状态误合并。
        var options=Enumerable.Range(0,5).Select(_=>Enumerable.Range(0,n).Select(_=>new Route[n]).ToArray()).ToArray();
        for(int a=0;a<n;a++)
        {
            var paths=Enumerable.Range(0,n).Select(_=>new List<Route>()).ToArray();
            void Walk(int u,int visited,Route path,bool? last)
            {
                paths[u].Add(path);
                for(int j=0;j<links.Count;j++)
                {
                    var l=links[j];
                    int v=l.A==u?l.B:l.B==u?l.A:-1;
                    if(v<0 || (visited&(1<<v))!=0)continue;
                    Walk(v,visited|(1<<v),new Route([..path.Legs,(u==l.A?1:-1)*(j+1)],
                        path.Road+(l.Water?0:l.Km),path.Water+(l.Water?l.Km:0),
                        path.Upstream+(l.Water && u==l.B?l.Km:0),
                        path.Transfers+(last!=null && last!=l.Water?1:0)),l.Water);
                }
            }
            Walk(a,1<<a,new([],0,0),null);
            for(int b=0;b<n;b++)
            {
                var routes=paths[b].OrderBy(r=>r.Km).ThenBy(r=>r.Days).ThenBy(r=>r.Rate).ToArray();
                options[0][a][b]=routes.MinBy(r=>r.Rate+r.Km)!;
                options[1][a][b]=routes[0];
                options[2][a][b]=routes.MinBy(r=>r.Days)!;
                options[3][a][b]=routes.MinBy(r=>r.Rate)!;
                options[4][a][b]=routes.First(r=>r.Water==0);
            }
        }
        return new(links.ToArray(),options[0],Weights,options,PlotSpan);
    }
}

namespace TownAI;

// 缓存只省去已验证的历史前缀。每个请求仍由种子、完整指令、草稿决定，缓存丢失可直接重演。
internal sealed class Playback
{
    readonly object gate=new();
    // 连续播放会提前取下一帧，保留前一月可立即暂停并修改指令。
    readonly Dictionary<(int Seed,bool Watch),(Checkpoint Current,Checkpoint? Previous)> latest=[];
    sealed record Checkpoint(World World,int[] Initial,List<Report> Rows);

    static bool Same(Orders a,Orders b)=>b!=null && a.Tax==b.Tax && a.Steward==b.Steward &&
        (a.Commands??[]).SequenceEqual(b.Commands??[]) &&
        b.Acts!=null && a.Acts.SequenceEqual(b.Acts) && b.Deals!=null && a.Deals.SequenceEqual(b.Deals) &&
        (a.Builds??[]).SequenceEqual(b.Builds??[]) && (a.Declined??[]).SequenceEqual(b.Declined??[]) &&
        (a.Builds==null)==(b.Builds==null) && (a.Declined==null)==(b.Declined==null);

    static bool Matches(Checkpoint? saved,Orders[] history,bool watch)
    {
        if(saved==null || saved.Rows.Count>history.Length)return false;
        if(watch)return true; // 看海历史仅含空指令，账本记录的是自治镇实际决策。
        for(int i=0;i<saved.Rows.Count;i++)
            if(!Same(saved.Rows[i].Orders,history[i]))return false;
        return true;
    }

    public Simulation.Result Run(Simulation request,CancellationToken cancel=default,bool incremental=false)
    {
        var saved=Load(request,cancel);
        return request.Snapshot(saved.World.Fork(),saved.Initial,saved.Rows,incremental);
    }

    public Forecast.Impact Compare(Forecast request,CancellationToken cancel=default)
        =>request.Compare(Load(request.Game,cancel).World,cancel);

    Checkpoint Load(Simulation request,CancellationToken cancel)
    {
        request.Validate();
        var history=request.History;
        var key=(request.Seed,request.Watch);
        Checkpoint? saved=null,previous=null;
        lock(gate)
        {
            if(latest.TryGetValue(key,out var cached))
            {
                (saved,previous)=cached;
                if(!Matches(saved,history,request.Watch))saved=Matches(previous,history,request.Watch)?previous:null;
            }
        }
        if(saved==null)
        {
            var first=new World(request.Seed,request.Watch);
            saved=new(first,first.Ages,[]);
            previous=null;
        }

        // 不修改已经发布的月初状态，避免预演、取消请求和并行标签页互相污染。
        if(saved.Rows.Count<history.Length)
        {
            var next=saved.World.Fork();
            List<Report> rows=[..saved.Rows];
            for(int i=rows.Count;i<history.Length;i++)
            {
                cancel.ThrowIfCancellationRequested();
                rows.Add(Simulation.Settle(next,i,history[i]));
            }
            previous=saved;
            saved=new(next,saved.Initial,rows);
        }
        cancel.ThrowIfCancellationRequested();
        lock(gate)
        {
            if(latest.Count>=4 && !latest.ContainsKey(key))latest.Remove(latest.Keys.First());
            latest[key]=(saved,previous);
        }
        return saved;
    }

    // 浏览器保留相同种子的地形及旧账本。每次只替换当前建筑、施工、当年汇总及累计值。
    public record Site(int Id,int Kind,int Level);
    public record District(int Peak,Site[] Sites,Project[] Projects,Building[] Buildings,Endowment Resources,Construction Office)
    {
        public static District From(TownMap map)=>new(map.Peak,
            map.Plots.Where(t=>t.Kind>=0).Select(t=>new Site(t.Id,t.Kind,t.Level)).ToArray(),
            map.Projects,map.Buildings,map.Resources,map.Office);
    }
    public record Update(int From,Report[] Ledger,Report? Preview,Summary? Year,Summary? Lifetime,District[] Maps);
    public static Update Changes(Simulation.Result result,int from)
    {
        if(from<0 || from>result.Ledger.Count)throw new ArgumentException("无效的账本起点。");
        return new(from,result.Ledger.Skip(from).ToArray(),result.Preview,result.Years.LastOrDefault(),
            result.Lifetime,[District.From(result.Map),..result.Others.Select(District.From)]);
    }
}

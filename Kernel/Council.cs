namespace TownAI;

// 指令仅记录本月的决定，税率和已颁布的法案由城镇持续保存。
public record Law(int Id, int Start, int Unlock);
public record ProgramRule(string Name, string Category, int Lock, int Cost, int Mood, string Effect, int Subsidy = 0);
public record Government(int Tax, int TaxUnlock, Law[] Laws, int Cost, int Mood, int[] Subsidies)
{
    public bool Active(int id) => Laws.Any(l=>l.Id==id);
    public int Capacity => Active(10) ? 3200 : 2400;
}

public sealed class Council
{
    public static readonly ProgramRule[] Programs =
    [
        new("农业扶持法","产业",3,0,0,"农业利润补贴 40%",40),
        new("矿业振兴法","产业",3,0,0,"采矿利润补贴 25%",25),
        new("林业扶持法","产业",3,0,0,"伐木利润补贴 25%",25),
        new("制造奖励法","产业",3,0,0,"制造利润补贴 30%",30),
        new("工时保障法","民生",3,250,12,"缩短工时，全行业人均产量另减 5%"),
        new("公共诊所","民生",6,900,4,"自然死亡概率降低 25%，不改变寿命上限"),
        new("育儿津贴","民生",6,750,4,"预期出生数提高 35%"),
        new("农田灌溉","生产",4,1400,0,"农业人均产量提高 20%"),
        new("工坊改良","生产",4,1100,0,"工具人均产量提高 25%"),
        new("节粮令","民生",2,100,-10,"口粮需求下降 15%，预期出生数另减 20%"),
        new("住宅扩建法","民生",6,1200,5,"额外增加 800 人的住房容量"),
        new("工具养护法","生产",3,650,0,"每件工具可供 7 人工作，原为 5 人"),
        new("集市庆典","民生",2,800,10,"定期举行庆典，改善居民心情"),
        new("联合采伐令","生产",4,850,-5,"采矿和伐木人均产量提高 15%")
    ];
    Dictionary<int,Law> laws = [];
    int tax = 15, taxUnlock;

    internal Council Fork()=>new(){tax=tax,taxUnlock=taxUnlock,laws=new(laws)};

    public Government Decide(int month, Orders order)
    {
        if (order.Tax is int next && next != tax)
        {
            if (month < taxUnlock) throw new ArgumentException("税率尚未解锁。");
            tax = next;
            taxUnlock = month + 3;
        }
        foreach (int id in order.Acts)
        {
            if (laws.TryGetValue(id,out var law))
            {
                if (month < law.Unlock) throw new ArgumentException("法案尚未解锁。");
                laws.Remove(id);
            }
            else laws.Add(id,new(id, month, month + Programs[id].Lock));
        }
        var subsidies = Enumerable.Range(0,Market.Count).Select(i=>i<4 && laws.ContainsKey(i)?Programs[i].Subsidy:0).ToArray();
        return new(tax,taxUnlock,laws.Values.OrderBy(l=>l.Id).ToArray(),
                   laws.Keys.Sum(i=>Programs[i].Cost),laws.Keys.Sum(i=>Programs[i].Mood),subsidies);
    }
}

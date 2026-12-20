namespace TownAI;

// 月末从七镇以外迁入，居民下月开始消费和求职。以下系数是游戏参数，非 MARIUS 原式。
public record Development(int Arrivals,int Adults,int Children,int Vacancies,int Appeal,
    int PurchasingPower,int ExportValue,int Comfort,string Constraint)
{
    public static Development Assess(Government gov,Welfare well,Population.Census residents,
        Inventory.Account account,Market.Sector[] sectors,LandReport land)
    {
        var goods=account.Goods;
        int n=residents.Total,free=land.Jobs.Sum()-residents.Working;
        int room=Math.Max(0,well.Capacity-n);
        int exports=goods.Sum(g=>g.ExportRevenue);
        int income=sectors.Sum(s=>s.Taxable-s.Tax+s.Subsidy)+exports/3;
        int basket=goods.Select((g,i)=>g.Need*sectors[i].Price).Sum();
        int power=(int)Math.Clamp(100L*income/Math.Max(1,basket),0,200);
        int vacancies=Math.Max(0,free);
        int appeal=Math.Clamp(well.Happiness-35+power/3+
            Math.Min(24,exports*4/Math.Max(1,n))+(gov.Active(5)?6:0)+(gov.Active(14)?8:0)+
            (gov.Active(15)?6:0)-well.CrowdPenalty,0,100);
        int comfort=goods.Any(g=>g.Lack>0)?0:Math.Clamp((power-55)/3,0,30);
        string cause=n==0?"无人居住":room<1?"住房已满":free<=0?"没有净空岗":
            goods[0].End<n?"口粮不足一月":goods.Any(g=>g.Lack>0)?"生活物资短缺":
            account.Money.End<0?"镇库负债":appeal<25?"吸引力偏低":"";
        // 迁入速度受本地就业、实际生活水平和住房共同限制，约每三位新居民中有一名儿童。
        int demand=Math.Min(Math.Max(0,free)*3/2,Math.Min(room,
            (int)((long)n*appeal*(gov.Active(14)?18:13)/100000)));
        int arrivals=cause.Length==0?demand:0;
        int children=arrivals/3;
        return new(arrivals,arrivals-children,children,vacancies,appeal,power,exports,comfort,
            cause.Length>0?cause:demand==room?"住房余量":demand==free*3/2?"岗位余量":"迁入速度");
    }
}

namespace TownAI;

// 幸福度使用已发生的短缺，避免让本月产量和本月幸福度互相循环依赖。
public record Welfare(int Happiness, int TaxMood, int SupplyPenalty,int CrowdPenalty,
                      int DebtPenalty, int JobPenalty, decimal Efficiency,int ToolLife,int Capacity,
                      int Parents, decimal ExpectedBirths)
{
    public static decimal Growth(int n, int capacity, decimal fertility)
        => 0.0046m * n * Math.Max(0, 1 - (decimal)n / capacity) * fertility;

    public static Welfare Measure(Government g, int[] ages, int penalty,int gold,int housing,decimal unemploymentRate)
    {
        int n=ages.Sum(), parents=ages[18..45].Sum();
        int taxes=(15-g.Tax)*2;
        int debt=gold<0?10:0;
        int capacity=g.Capacity+housing;
        int crowd=Math.Max(0, n*100/capacity-80);
        int jobs=(int)Math.Round(unemploymentRate,MidpointRounding.AwayFromZero);
        int happy=Math.Clamp(70+taxes+g.Mood-penalty-crowd-debt-jobs,0,100);
        decimal productivity=(65m+happy/2m)*(g.Active(4)?0.95m:1m)*(g.Active(15)?1.08m:1m);
        decimal fertility=Math.Min(1.25m, parents/(0.405m*Math.Max(n,1))) * happy/70m *
                          (g.Active(6)?1.35m:1m)*(g.Active(9)?0.8m:1m);
        return new(happy,taxes,penalty,crowd,debt,jobs,productivity,g.Active(11)?7:5,capacity,
                   parents,Growth(n,capacity,fertility));
    }
}

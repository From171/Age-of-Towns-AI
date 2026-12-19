namespace TownAI;

// 物资和职业的固定顺序：粮食/农民、矿石/矿工、木材/伐木工、工具/工人。
public sealed record TownPolicy(int Tax, int[] Subsidy);
public sealed record Orders(TownPolicy Policy, int[] Trade, int[] Store)
{
    public static Orders Default => new(new(15, new int[4]), new int[4], new int[4]);

    public void Validate()
    {
        if (Policy is not { Tax: >= 0 and <= 30, Subsidy.Length: 4 } ||
            Policy.Subsidy.Any(n => n is < 0 or > 80) ||
            Trade is not { Length: 4 } || Store is not { Length: 4 } ||
            Trade.Concat(Store).Any(n => n is < -100000 or > 100000))
            throw new ArgumentException("政策或订单超出范围。");
    }
}

public static class Market
{
    public static readonly string[] Names = ["粮食", "矿石", "木材", "工具"];
    static readonly int[] BasePrice = [10, 25, 25, 50];
    static readonly int[] UnitOutput = [6, 3, 3, 2];
    static readonly int[] Cost = [20, 30, 30, 50];

    // 固定序列的均值回归报价。只依赖月份和品类，重读存档时可逐月复现。
    public static int[] Quote(int month, int[] previous)
    {
        var prices = new int[4];
        for (int i = 0; i < 4; i++)
        {
            int basis = BasePrice[i], radius = basis / 5;
            uint x = unchecked((uint)(month * 4 + i + 71) * 2654435761u);
            x = unchecked((x ^ (x >> 16)) * 2246822519u);
            int step = (basis + 9) / 10;
            int change = (int)((x >> 8) % (2 * step + 1)) - step;
            int next = previous[i] + change + (basis - previous[i]) / 3;
            prices[i] = month == 0 ? basis : Math.Clamp(next, basis - radius, basis + radius);
        }
        return prices;
    }

    public record Sector(int Price, int Buy, int Sell, int Output, int Cost, int BaseProfit,
                         decimal Profit, int Workers, int Production, int Tax, int Subsidy);

    public static Sector[] Evaluate(int[] prices, TownPolicy policy)
    {
        return prices.Select((price, i) =>
        {
            int profit = price * UnitOutput[i] - Cost[i];
            decimal net = profit * (100 - policy.Tax + policy.Subsidy[i]) / 100m;
            int spread = (price + 9) / 10;
            return new Sector(price, price + spread, price - spread, UnitOutput[i], Cost[i],
                              profit, net, 0, 0, 0, 0);
        }).ToArray();
    }

    public static Sector Settle(Sector s, int workers, int tax, int subsidy)
    {
        int income = workers * s.BaseProfit;
        return s with { Workers = workers, Production = workers * s.Output,
                        Tax = income * tax / 100, Subsidy = income * subsidy / 100 };
    }
}

namespace TownAI;

public record Report(int Month, Orders Orders, Population.Census Before, Population.Changes Changes,
                     Market.Sector[] Sectors, Inventory.Account Account, int HungerDeaths,
                     Population.Census After)
{
    public bool Supplied => Account.Goods.All(f => f.Lack == 0);
}

// 一次请求独立重演整段政策历史。预览只在本次实例上结算，刷新不改变进度。
public sealed class Town
{
    readonly Population population = new();
    readonly Inventory inventory = new();
    int[] prices = new int[4];
    public const int Limit = 360;

    public Report RunMonth(int month, Orders orders)
    {
        orders.Validate();
        var policy = orders.Policy;
        prices = Market.Quote(month, prices);
        var sectors = Market.Evaluate(prices, policy);
        var before = population.Count();
        var changes = population.Advance(month, sectors.Select(s => s.Profit).ToArray());
        var current = population.Count();
        for (int i = 0; i < 4; i++)
            sectors[i] = Market.Settle(sectors[i], current.Jobs[i], policy.Tax, policy.Subsidy[i]);
        var account = inventory.Close(current.Total, sectors, orders);
        int deaths = population.Hunger(account.Goods[0].Lack);
        return new(month, orders, before, changes, sectors, account, deaths, population.Count());
    }
}

public record Simulation(Orders[] History, Orders Draft)
{
    public record Result(List<Report> Ledger, Report? Preview);
    public Result Replay()
    {
        if (History == null || Draft == null || History.Length > Town.Limit)
            throw new ArgumentException("存档无效或已超出 30 年。");
        Town town = new();
        List<Report> ledger = [];
        foreach (var order in History)
        {
            if (order is null) throw new ArgumentException("缺少月度指令。");
            var row = town.RunMonth(ledger.Count, order);
            if (row.Account.Errors.Count > 0 || row.Before.Total == 0)
                throw new ArgumentException($"第 {ledger.Count + 1} 月的结算无效。");
            ledger.Add(row);
        }
        bool ended = ledger.Count == Town.Limit || ledger.LastOrDefault()?.After.Total == 0;
        return new(ledger, ended ? null : town.RunMonth(ledger.Count, Draft));
    }
}

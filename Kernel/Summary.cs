namespace TownAI;

// 期初期末取端点，流量逐月求和。绝不把每月库存或人口相加。
public record Summary(int From, int To, int FullMonths, int Born, int Natural, int Hunger,
                      int Adults, int Retired, int[] DeathsByAge, Inventory.Budget Money,
                      Inventory.Flow[] Goods, int ContractIncome, int ContractExpense, double Happiness,int Arrivals)
{
    public static Summary Of(Report[] rows)
    {
        var money = rows.Select(x => x.Account.Money).ToArray();
        var budget = new Inventory.Budget(money[0].Start, money.Sum(m=>m.Tax),money.Sum(m=>m.Subsidy),
            money.Sum(m=>m.Upkeep),money.Sum(m=>m.Relief),money.Sum(m=>m.Trade),money[^1].End,
            money.Sum(m=>m.Programs),money.Sum(m=>m.Interest),money.Sum(m=>m.Construction),money.Sum(m=>m.Freight),money.Sum(m=>m.Maintenance),money.Sum(m=>m.Military));
        var goods = Enumerable.Range(0,Market.Count).Select(i =>
        {
            var g = rows.Select(x=>x.Account.Goods[i]).ToArray();
            return new Inventory.Flow(g[0].Start,g[0].Reserve,g.Sum(f=>f.Trade),g.Sum(f=>f.Paid),
                g.Sum(f=>f.Store),g.Sum(f=>f.Made),g.Sum(f=>f.Need),g.Sum(f=>f.Used),g.Sum(f=>f.Lack),
                g[^1].End,g[^1].Stored,g.Sum(f=>f.Spot),g.Sum(f=>f.Cover),g.Sum(f=>f.Input),g.Sum(f=>f.Construction),
                g.Sum(f=>f.Sent),g.Sum(f=>f.Received),g[^1].InTransit,g.Sum(f=>f.Freight),g.Sum(f=>f.ExportRevenue));
        }).ToArray();
        var contracts = rows.SelectMany(x=>x.Contracts).ToArray();
        return new(rows[0].Month,rows[^1].Month,rows.Count(x=>x.Supplied),rows.Sum(x=>x.Changes.Born),
            rows.Sum(x=>x.Changes.Natural),rows.Sum(x=>x.HungerDeaths),rows.Sum(x=>x.Changes.Adults),
            rows.Sum(x=>x.Changes.Retired),Enumerable.Range(0,120).Select(i=>rows.Sum(x=>x.Changes.DeathsByAge[i])).ToArray(),
            budget,goods,contracts.Sum(c=>Math.Max(0,-c.Paid)),contracts.Sum(c=>Math.Max(0,c.Paid)),rows.Average(r=>r.Well.Happiness),rows.Sum(r=>r.Development.Arrivals));
    }
}

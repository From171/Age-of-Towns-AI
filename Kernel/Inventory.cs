namespace TownAI;

public sealed class Inventory
{
    public struct ResourceStock
    {
        public int Food, Wood, Ore, Gold, Tool;
        public readonly int[] Items => [Food, Ore, Wood, Tool];
        public ResourceStock(int[] items, int gold) =>
            (Food, Ore, Wood, Tool, Gold) = (items[0], items[1], items[2], items[3], gold);
    }
    public ResourceStock ReserveStock { get; private set; } = new([600, 0, 0, 0], 0);
    public ResourceStock WarehouseStock { get; private set; } = new([2400, 360, 540, 160], 18000);

    public record Flow(int Start, int Reserve, int Trade, int Paid, int Store, int Made,
                       int Need, int Used, int Lack, int End, int Stored);
    public record Budget(int Start, int Tax, int Subsidy, int Upkeep, int Relief, int Trade, int End);
    public record Account(Flow[] Goods, Budget Money, List<string> Errors);
    public Account Close(int mouths, Market.Sector[] sectors, Orders orders)
    {
        int[] needs = [mouths, (mouths + 4) / 5, (mouths + 3) / 4, (mouths + 9) / 10];
        var flows = new Flow[4];
        var errors = new List<string>();
        for (int i = 0; i < 4; i++)
        {
            int start = WarehouseStock.Items[i], locked = ReserveStock.Items[i];
            int trade = orders.Trade[i], store = orders.Store[i];
            int paid = trade * (trade >= 0 ? sectors[i].Buy : sectors[i].Sell);
            int available = start + trade - store;
            if (available < 0) errors.Add(Market.Names[i] + "的售出与封存量超出可用库存。");
            if (locked + store < 0) errors.Add(Market.Names[i] + "的提取量超过储备。");
            int made = sectors[i].Production, need = needs[i];
            int used = Math.Min(need, Math.Max(0, available + made));
            flows[i] = new(start, locked, trade, paid, store, made, need, used, need - used,
                           available + made - used, locked + store);
        }
        int gold = WarehouseStock.Gold;
        int tax = sectors.Sum(s => s.Tax), subsidy = sectors.Sum(s => s.Subsidy);
        int upkeep = mouths * 2, relief = flows.Skip(1).Sum(f => f.Lack) * 10;
        int cash = -flows.Sum(f => f.Paid);
        int end = gold + tax - subsidy - upkeep - relief + cash;
        if (end < 0) errors.Add($"镇库还差 {-end} 金，请出售物资、提高税率或削减开支。");
        if (errors.Count == 0)
        {
            WarehouseStock = new(flows.Select(f => f.End).ToArray(), end);
            ReserveStock = new(flows.Select(f => f.Stored).ToArray(), 0);
        }
        return new(flows, new(gold, tax, subsidy, upkeep, relief, cash, end), errors);
    }
}

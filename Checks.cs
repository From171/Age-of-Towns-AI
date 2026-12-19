using System.Text.Json;
namespace TownAI;

static class Checks
{
    static void Verify(bool condition, string message)
    {
        if (!condition) throw new Exception(message);
    }
    public static void Run()
    {
        var baseline = Orders.Default;
        var farm = Orders.Default;
        farm.Policy.Subsidy[0] = 40;
        var first = new Town().RunMonth(0, baseline);
        var aided = new Town().RunMonth(0, farm);
        var release = Orders.Default;
        release.Store[0] = -600;
        var free = new Town().RunMonth(0, release);
        Verify(free.After.Jobs.SequenceEqual(first.After.Jobs), "库存不得影响职业");
        Verify(aided.After.Jobs[0] > first.After.Jobs[0], "补贴必须吸引农民");
        Verify(first.Before.Total == 1200 && first.After.Jobs[0] == 184 &&
               first.Account.Goods[0].End == 2304 && first.Account.Money.End == 20965, "首月默认值");
        Verify(aided.After.Jobs[0] == 229 && aided.Account.Goods[0].End == 2574 &&
               aided.Account.Money.End == 17254, "首月农业补贴 40%");

        var bad = Orders.Default;
        bad.Trade[0] = -2401;
        bad.Store[1] = -1;
        bad.Trade[3] = 100000;
        Verify(new Town().RunMonth(0,bad).Account.Errors.Count == 3, "超卖、超提、透支");
        var trade = Orders.Default;
        trade.Trade[0] = 100;
        trade.Trade[1] = -100;
        trade.Store[2] = 120;
        var history = new Simulation([trade, release, farm], baseline);
        var replay = history.Replay();
        Verify(JsonSerializer.Serialize(replay) == JsonSerializer.Serialize(history.Replay()), "复现失败");
        Verify(replay.Ledger[0].Account.Money.Trade == 1100, "买卖差价");
        Verify(replay.Ledger[1].Account.Goods[2].Reserve == 120, "储备跨月");

        CheckYears(baseline, 247, 0);
        var supported = Orders.Default with { Policy = new TownPolicy(30, [30, 0, 0, 0]) };
        CheckYears(supported, 360, 1834);
        Console.WriteLine("PASS");
    }

    static void CheckYears(Orders orders, int expectedMonths, int expectedPopulation)
    {
        var town = new Town();
        int lost = 0, checkedMonths = 0, firstLack = 0;
        for (int month = 0; month < Town.Limit; month++)
        {
            var r = town.RunMonth(month,orders);
            var b = r.Account.Money;
            Verify(r.Account.Errors.Count == 0, $"月 {month+1} 透支");
            Verify(r.Before.Total + r.Changes.Born - r.Changes.Natural - r.HungerDeaths == r.After.Total, "人口");
            Verify(r.Changes.Chosen.Sum() == r.Changes.Applicants, "就业");
            Verify(b.Start + b.Tax - b.Subsidy - b.Upkeep - b.Relief + b.Trade == b.End,"财政");
            for (int i = 0; i < 4; i++)
            {
                int basis = new[]{10,25,25,50}[i];
                Verify(Math.Abs(r.Sectors[i].Price - basis) <= basis / 5,"价格");
                var g = r.Account.Goods[i];
                Verify(g.Start + g.Reserve + g.Made + g.Trade == g.End + g.Stored + g.Used &&
                       g.Need == g.Used + g.Lack && g.End >= 0 && g.Stored >= 0,"物资");
            }
            lost += r.HungerDeaths;
            checkedMonths++;
            if (firstLack == 0 && r.Account.Goods[0].Lack > 0) firstLack = month + 1;
            if (r.After.Total == 0) break;
        }
        if (expectedPopulation == 0) Verify(firstLack == 6 && lost > 0, "应覆盖第六月饥荒");
        Verify(checkedMonths == expectedMonths, "终局月份");
        var simulation = new Simulation(Enumerable.Repeat(orders, checkedMonths).ToArray(), orders);
        var final = simulation.Replay();
        Verify(final.Preview == null && final.Ledger[^1].After.Total == expectedPopulation, "终局人口");
        Console.WriteLine($"{checkedMonths} months, famine deaths {lost}, final population {expectedPopulation}");
    }
}

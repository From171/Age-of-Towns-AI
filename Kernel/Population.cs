namespace TownAI;

public sealed class Population
{
    const int AdultAgeYears = 16, RetireAgeYears = 60, DeathAgeYears = 120;
    public int[] ChildPop { get; } = new int[AdultAgeYears * 12];
    public struct WorkingPop
    {
        public int WorkerPop, FarmerPop, MinerPop, LumberjackPop;
        public readonly int[] Counts => [FarmerPop, MinerPop, LumberjackPop, WorkerPop];
        public readonly int Total => FarmerPop + MinerPop + LumberjackPop + WorkerPop;
        public WorkingPop(int[] counts) =>
            (FarmerPop, MinerPop, LumberjackPop, WorkerPop) = (counts[0], counts[1], counts[2], counts[3]);
    }
    public WorkingPop[] workingPop { get; } = new WorkingPop[(RetireAgeYears - AdultAgeYears) * 12];
    public int[] OldPop { get; } = new int[(DeathAgeYears - RetireAgeYears) * 12];

    public record Census(int Children, int[] Jobs, int Elderly)
    {
        public int Working => Jobs.Sum();
        public int Total => Children + Working + Elderly;
    }
    public Census Count()
    {
        int[] jobs = new int[4];
        foreach (var p in workingPop)
        {
            jobs[0] += p.FarmerPop;
            jobs[1] += p.MinerPop;
            jobs[2] += p.LumberjackPop;
            jobs[3] += p.WorkerPop;
        }
        return new(ChildPop.Sum(), jobs, OldPop.Sum());
    }

    public Population()
    {
        // 开局把职业分散到各月龄，避免一整代人都在同一行业。
        int[] jobs = [200, 180, 220, 192];
        for (int i = 0; i < ChildPop.Length; i++) ChildPop[i] = 1 + i / 4 % 2;
        for (int i = 0; i < 120; i++) OldPop[i * 6 + 5] = 1;
        Fill(Enumerable.Range(0, workingPop.Length), jobs, i => 1 + i / 4 % 2);
    }

    // 按剩余名额比例逐个安排，保持每个年龄组总人数不变。
    void Fill(IEnumerable<int> slots, int[] jobs, Func<int, int> size)
    {
        int[] placed = new int[4];
        foreach (int i in slots)
        {
            WorkingPop group = default;
            int n = size(i);
            for (int j = 0; j < n; j++)
            {
                int best = -1;
                for (int k = 0; k < 4; k++)
                    if (jobs[k] > placed[k] && (best == -1 ||
                        (2 * placed[k] + 1) * jobs[best] < (2 * placed[best] + 1) * jobs[k])) best = k;
                placed[best]++;
                switch (best)
                {
                    case 0: group.FarmerPop++; break;
                    case 1: group.MinerPop++; break;
                    case 2: group.LumberjackPop++; break;
                    case 3: group.WorkerPop++; break;
                }
            }
            workingPop[i] = group;
        }
    }

    // 唯一的择业信号是个人净利润，立方放大差异。最大余数法保住整数总人数。
    public static int[] AllocateJobs(int people, decimal[] profits)
    {
        var weights = profits.Select(p => p * p * p).ToArray();
        decimal sum = weights.Sum();
        var quotas = weights.Select(w => w * people / sum).ToArray();
        var result = quotas.Select(q => (int)q).ToArray();
        foreach (int i in Enumerable.Range(0, 4).OrderByDescending(i => quotas[i] - result[i])
                                    .Take(people - result.Sum())) result[i]++;
        return result;
    }

    decimal birthFraction, hungerFraction;
    public record Changes(int Adults, int Retired, int Natural, int Born, int Applicants, int[] Chosen);
    public Changes Advance(int month, decimal[] profits)
    {
        int adults = ChildPop[^1], retired = workingPop[^1].Total, natural = OldPop[^1];
        Array.Copy(OldPop, 0, OldPop, 1, OldPop.Length - 1);
        OldPop[0] = retired;
        Array.Copy(workingPop, 0, workingPop, 1, workingPop.Length - 1);
        workingPop[0] = new([adults, 0, 0, 0]);
        Array.Copy(ChildPop, 0, ChildPop, 1, ChildPop.Length - 1);
        birthFraction += Count().Working * 0.0025m;
        int born = (int)birthFraction;
        birthFraction -= born;
        ChildPop[0] = born;

        // 新成年人及每隔四个月重新择业的在职者。分批汇总以避免小组取整偏差。
        var slots = Enumerable.Range(0, workingPop.Length).Where(i => i % 4 == 0).ToArray();
        int applicants = slots.Sum(i => workingPop[i].Total);
        int[] chosen = AllocateJobs(applicants, profits);
        Fill(slots, chosen, i => workingPop[i].Total);
        return new(adults, retired, natural, born, applicants, chosen);
    }

    public int Hunger(int foodShortage)
    {
        hungerFraction += foodShortage * 0.05m;
        int deaths = (int)hungerFraction;
        hungerFraction -= deaths;
        if (deaths == 0) return 0;
        // 按人口比例分摊饥荒死亡，累计余数，避免优先扣某个职业。
        int total = Count().Total, carry = total / 2;
        int Survive(int n)
        {
            carry += deaths * n;
            int lost = carry / total;
            carry %= total;
            return n - lost;
        }
        for (int i = 0; i < ChildPop.Length; i++) ChildPop[i] = Survive(ChildPop[i]);
        for (int i = 0; i < workingPop.Length; i++)
            workingPop[i] = new(workingPop[i].Counts.Select(Survive).ToArray());
        for (int i = 0; i < OldPop.Length; i++) OldPop[i] = Survive(OldPop[i]);
        return deaths;
    }
}


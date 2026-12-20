namespace TownAI;

public sealed class Population
{
    const int AdultAgeYears = 16, RetireAgeYears = 60, DeathAgeYears = 120;
    public int[] ChildPop { get; private set; } = new int[AdultAgeYears * 12];
    const int N=Market.Count;
    [System.Runtime.CompilerServices.InlineArray(N+1)]
    public struct WorkingPop
    {
        int first;
        public int Unemployed { get=>this[N]; set=>this[N]=value; }
        public int[] Counts => this[..].ToArray();
        public int Total { get { int n=0; for(int i=0;i<=N;i++)n+=this[i]; return n; } }
        public WorkingPop(int[] counts) { counts.CopyTo(this[..]); }
    }
    public WorkingPop[] workingPop { get; private set; } = new WorkingPop[(RetireAgeYears - AdultAgeYears) * 12];
    public int[] OldPop { get; private set; } = new int[(DeathAgeYears - RetireAgeYears) * 12];

    internal Population Fork()
    {
        var copy=(Population)MemberwiseClone();
        copy.ChildPop=ChildPop.ToArray();
        copy.workingPop=workingPop.ToArray();
        copy.OldPop=OldPop.ToArray();
        return copy;
    }

    public record Census(int Children, int[] Jobs, int Elderly, int Unemployed)
    {
        public int Working => Jobs.Sum()+Unemployed;
        public decimal UnemploymentRate => Working==0 ? 0 : 100m*Unemployed/Working;
        public int Total => Children + Working + Elderly;
    }
    public Census Count()
    {
        int[] jobs = new int[N];
        foreach (var p in workingPop)
            for(int k=0;k<N;k++)jobs[k]+=p[k];
        return new(ChildPop.Sum(), jobs, OldPop.Sum(),workingPop.Sum(p=>p.Unemployed));
    }

    public Population(int zone=0)
    {
        // 开局把职业分散到各月龄，避免一整代人都在同一行业。
        int[] jobs = [200,80,92,116,72,72,84,64,12];
        // 无矿镇的初始工人就在本地优势行业任职，不在首月制造虚假裁员。
        if(Region.All[zone].Iron==0){jobs[zone switch {1=>0,3=>2,4=>3,_=>4}]+=jobs[1];jobs[1]=0;}
        if(Region.All[zone].Coal==0){jobs[zone switch {1=>0,4=>3,_=>5}]+=jobs[6];jobs[6]=0;}
        for (int i = 0; i < ChildPop.Length; i++) ChildPop[i] = 1 + i / 4 % 2;
        // 用生命表的生存曲线分配 120 位老人，避免开局出现大量百岁老人。
        double[] survival = new double[OldPop.Length];
        survival[0] = 1;
        for (int i = 1; i < survival.Length; i++)
            survival[i] = survival[i - 1] * (1 - Mortality.Monthly[60 + (i - 1) / 12]);
        double cumulative = 0, scale = 120 / survival.Sum();
        for (int i = 0; i < survival.Length; i++)
        {
            int previous = (int)Math.Round(cumulative);
            cumulative += survival[i] * scale;
            OldPop[i] = (int)Math.Round(cumulative) - previous;
        }
        Fill(Enumerable.Range(0, workingPop.Length), jobs, i => 1 + i / 4 % 2);
    }

    // 按剩余名额比例逐个安排，保持每个年龄组总人数不变。
    void Fill(IEnumerable<int> slots, int[] jobs, Func<int, int> size)
    {
        int[] placed = new int[N+1];
        foreach (int i in slots)
        {
            WorkingPop group = default;
            int n = size(i);
            for (int j = 0; j < n; j++)
            {
                int best = -1;
                for (int k = 0; k <= N; k++)
                    if (jobs[k] > placed[k] && (best == -1 ||
                        (2 * placed[k] + 1) * jobs[best] < (2 * placed[best] + 1) * jobs[k])) best = k;
                placed[best]++;
                group[best]++;
            }
            workingPop[i] = group;
        }
    }

    // 择业参考可售产量下的个人净利，平方放大差异。最大余数法保住整数总人数。
    public static int[] AllocateJobs(int people, decimal[] profits)
    {
        var weights = profits.Select(p => p * p).ToArray();
        decimal sum = weights.Sum();
        if(sum==0) return AllocateJobs(people,Enumerable.Repeat(1m,profits.Length).ToArray());
        var quotas = weights.Select(w => w * people / sum).ToArray();
        var result = quotas.Select(q => (int)q).ToArray();
        foreach (int i in Enumerable.Range(0, profits.Length).OrderByDescending(i => quotas[i] - result[i])
                                    .Take(people - result.Sum())) result[i]++;
        return result;
    }

    public int[] Ages()
    {
        int[] ages = new int[120];
        for (int i = 0; i < ChildPop.Length; i++) ages[i / 12] += ChildPop[i];
        for (int i = 0; i < workingPop.Length; i++) ages[16 + i / 12] += workingPop[i].Total;
        for (int i = 0; i < OldPop.Length; i++) ages[60 + i / 12] += OldPop[i];
        return ages;
    }

    int[] ApplyMortality(Random rng, bool clinic)
    {
        int[] losses = new int[120];
        int Keep(int count, int months)
        {
            if (count == 0) return 0;
            int left = Mortality.Survivors(count, months, rng, clinic);
            losses[months / 12] += count - left;
            return left;
        }
        for (int i = 0; i < ChildPop.Length; i++) ChildPop[i] = Keep(ChildPop[i],i);
        for (int i = 0; i < workingPop.Length; i++)
        {
            ref var group = ref workingPop[i];
            int age = 192 + i;
            for(int k=0;k<=N;k++)group[k]=Keep(group[k],age);
        }
        for (int i = 0; i < OldPop.Length; i++) OldPop[i] = Keep(OldPop[i],720+i);
        return losses;
    }

    decimal birthFraction;
    // 游戏平衡假设。默认每人每月需粮 1 千克，全镇断粮一月约有 5% 额外死亡。
    public const int KgPerHungerDeath = 20;
    int hungerRemainder;
    public record Changes(int Adults, int Retired, int Natural, int Born, int Applicants, int[] Chosen, int[] DeathsByAge,
                          int[] YoungHires, int[] Rehired, int Displaced, int Unemployed,int[] Openings);
    public Changes Advance(Random rng, decimal[] profits, bool clinic, decimal expectedBirths, int[] capacity)
    {
        var losses = ApplyMortality(rng, clinic);
        int adults = ChildPop[^1], retired = workingPop[^1].Total, natural = losses.Sum();
        Array.Copy(OldPop, 0, OldPop, 1, OldPop.Length - 1);
        OldPop[0] = retired;
        Array.Copy(workingPop, 0, workingPop, 1, workingPop.Length - 1);
        workingPop[0] = new(){Unemployed=adults};
        Array.Copy(ChildPop, 0, ChildPop, 1, ChildPop.Length - 1);
        birthFraction += Count().Working == 0 ? 0 : expectedBirths;
        int born = (int)birthFraction;
        birthFraction -= born;
        ChildPop[0] = born;

        // 在职者保留岗位。岗位收缩时按各年龄段人数比例分摊裁减。
        var employed=Count().Jobs;
        int[] free=new int[N];
        // 本月裁减者下月才进入求职队列，不能在同月直接换行业。
        var waitingByAge=workingPop.Select(p=>p.Unemployed).ToArray();
        int displaced=0;
        for(int k=0;k<N;k++)
        {
            int excess=Math.Max(0,employed[k]-capacity[k]);
            free[k]=Math.Max(0,capacity[k]-employed[k]);
            if(excess==0)continue;
            displaced+=excess;
            int carry=employed[k]/2;
            for(int i=1;i<workingPop.Length;i++)
            {
                var group=workingPop[i].Counts;
                carry+=group[k]*excess;
                int loss=carry/employed[k];
                carry%=employed[k];
                group[k]-=loss;
                group[N]+=loss;
                workingPop[i]=new(group);
            }
        }

        // 招聘前的全部空岗都可录用。两批求职者依次使用同一份空岗余额。
        int[] openings=free.ToArray();
        // 新成年人与其余待业者分两批申请，未获录用者保留在原月龄。
        int waiting=waitingByAge.Skip(1).Sum();
        var young=Hire(adults,profits,free);
        workingPop[0]=new([..young,adults-young.Sum()]);
        var returning=Hire(waiting,profits,free);
        // 在职者不参与求职。录用只改变原待业者，保留每个人所属的月龄。
        int[] remaining=returning.ToArray();
        for(int i=1;i<workingPop.Length;i++)
        {
            int waitingHere=waitingByAge[i];
            for(int k=0;k<N && waitingHere>0;k++)
            {
                int n=Math.Min(remaining[k],waitingHere);
                workingPop[i].Unemployed-=n;
                workingPop[i][k]+=n;
                waitingHere-=n;
                remaining[k]-=n;
            }
        }
        var chosen=Enumerable.Range(0,N).Select(k=>young[k]+returning[k]).ToArray();
        int unemployed=adults+waiting+displaced-chosen.Sum();
        return new(adults,retired,natural,born,adults+waiting,chosen,losses,
                   young,returning,displaced,unemployed,openings);
    }

    // 满员的行业退出本轮，剩余名额按原利润权重继续分配。
    static int[] Hire(int people,decimal[] profits,int[] free)
    {
        int[] assigned=new int[N];
        while(people>0 && free.Any(n=>n>0))
        {
            var weights=profits.Select((p,i)=>free[i]>0?p:0).ToArray();
            if(weights.Sum()==0)
            {
                weights=free.Select(v=>v>0?1m:0m).ToArray();
            }
            var choices=AllocateJobs(people,weights);
            for(int i=0;i<N;i++)
            {
                int n=Math.Min(free[i],choices[i]);
                people-=n;
                assigned[i]+=n;
                free[i]-=n;
            }
        }
        return assigned;
    }

    // 用月序分散新居民年龄，不消耗自然死亡的随机序列。
    public void SettleFamilies(Development migration,int month)
    {
        for(int i=0;i<migration.Adults;i++)
            workingPop[48+(month*53+i*73)%264].Unemployed++;
        for(int i=0;i<migration.Children;i++)
            ChildPop[(month*31+i*43)%192]++;
    }

    public int Hunger(int foodShortage)
    {
        hungerRemainder += foodShortage;
        int deaths = hungerRemainder / KgPerHungerDeath;
        hungerRemainder %= KgPerHungerDeath;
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


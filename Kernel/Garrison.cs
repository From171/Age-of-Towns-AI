namespace TownAI;

// Target 是军种、路段下标或商路起点。跨镇护送按指定路径部署，不绑定订单。
public record Command(string Action,int Target,int To=-1,int Strategy=0,int Teams=2);
public record Mission(int Leg,bool Assault,int Return,int Soldiers);
public record Danger(int Leg,bool Raid,int SafeUntil,int GuardUntil,int NextRaid,int Camp,int LossPercent);
public record Camp(int Id,string Name,int X,int Y,bool Water,int Strength,int Maximum,int SafeUntil);
public record Battle(int Camp,int Troops,int Enemy,bool Won,int Casualties,int EnemyLoss);
public record Defense(int[] Capacity,int[] Units,int[] Idle,Mission[] Missions,Danger[] Dangers,int Hiring,int Campaign,int Pay,
    int[] Soldiers,Camp[] Camps,Battle[] Battles)
{
    public int Ambush(Transport.Route route)
    {
        foreach(int id in route.Legs)
        {
            var d=Dangers[Math.Abs(id)-1];
            if(d.Raid)return d.Leg;
        }
        return -1;
    }
    public int Loss(int leg,int quantity)=>leg<0?0:(quantity*Dangers[leg].LossPercent+99)/100;
}

internal sealed class Garrison
{
    // 每座营寨控制相邻的若干路段。营寨坐标与城镇共用图幅。
    static readonly int[] Owners=[0,1,2,3,0,0,1,4,5,5,3,2,3,3,2];
    Camp[] camps=[
        new(0,"石牙寨",447,314,false,54,54,0),
        new(1,"松岭寨",823,236,false,36,36,0),
        new(2,"赤崖寨",1130,390,false,47,47,0),
        new(3,"荒原寨",537,727,false,30,30,0),
        new(4,"黑帆湾",602,510,true,28,28,0),
        new(5,"暗礁港",1025,553,true,51,51,0)
    ];
    const int Size=20;
    int[] soldiers=[0,0];
    List<Mission> missions=[];
    public Garrison Fork()=>new(){soldiers=[..soldiers],camps=[..camps],missions=[..missions]};
    static int Branch(int leg)=>Transport.Map.Links[leg].Water?1:0;

    public Defense Resolve(int month,Town home,Town.Opening opening,bool watch)
    {
        missions.RemoveAll(m=>m.Return<=month);
        int[] capacity=[home.Capacity(false),home.Capacity(true)];
        int hiring=0,campaign=0;
        List<Battle> battles=[];
        int Free(int k)=>soldiers[k]-missions.Where(m=>Branch(m.Leg)==k).Sum(m=>m.Soldiers);
        int Idle(int k)=>Free(k)/Size;
        int Units(int k)=>(soldiers[k]+Size-1)/Size;
        int Guard(int j)=>missions.FirstOrDefault(m=>m.Leg==j&&!m.Assault)?.Return??0;
        for(int k=0;k<2;k++)
        {
            soldiers[k]=Math.Min(soldiers[k],capacity[k]*Size);
            while(Free(k)<0)missions.RemoveAt(missions.FindLastIndex(m=>Branch(m.Leg)==k));
        }
        for(int id=0;id<camps.Length;id++)
        {
            var c=camps[id];
            if(c.SafeUntil>month)continue;
            camps[id]=c with {Strength=c.Strength==0?c.Maximum:Math.Min(c.Maximum,c.Strength+2),SafeUntil=0};
        }
        int NextRaid(int j)
        {
            int start=Math.Max(Math.Max(month,6),Math.Max(camps[Owners[j]].SafeUntil,Guard(j)));
            return start+(5-(start+j*3)%5)%5;
        }
        bool Hazard(int j)=>NextRaid(j)==month;
        void Patrol(int[] legs)
        {
            var eligible=legs.Where(j=>Guard(j)==0 && camps[Owners[j]].SafeUntil<month+3).ToArray();
            var renew=legs.Where(j=>Guard(j)>0 && Guard(j)<month+3 && camps[Owners[j]].SafeUntil<month+3).ToArray();
            if(eligible.Length+renew.Length==0)throw new ArgumentException("全线已受保护。");
            for(int k=0;k<2;k++)
                if(eligible.Count(j=>Branch(j)==k)>Idle(k))throw new ArgumentException("整条商路的待命兵力不足。");
            foreach(int j in renew)
            {
                int index=missions.FindIndex(m=>!m.Assault && m.Leg==j);
                missions[index]=missions[index] with {Return=month+3};
            }
            foreach(int j in eligible)missions.Add(new(j,false,month+3,Size));
        }
        void Execute(Command cmd)
        {
            if(cmd==null)throw new ArgumentException("缺少军令。");
            int j=cmd.Target;
            if(cmd.Action is "hire" or "dismiss" && j is 0 or 1)
            {
                if(cmd.Action=="dismiss")
                {
                    if(Free(j)==0)throw new ArgumentException("没有可遣散的待命士兵。");
                    soldiers[j]-=Math.Min(Size,Free(j));
                }
                else
                {
                    int n=Math.Min(Size,capacity[j]*Size-soldiers[j]);
                    if(n<=0)throw new ArgumentException("驻地不足，请先建造或升级兵营、船坞。");
                    soldiers[j]+=n;hiring+=n*(j==0?20:30);
                }
                return;
            }
            if(cmd.Action=="convoy")
            {
                if(j<0 || j>=World.Places.Length || cmd.To<0 || cmd.To>=World.Places.Length ||
                    j==cmd.To || cmd.Strategy is <0 or >4)throw new ArgumentException("商路起讫或路线无效。");
                Patrol(Transport.Path(j,cmd.To,cmd.Strategy).Legs.Select(x=>Math.Abs(x)-1).ToArray());
                return;
            }
            if(j<0 || j>=Owners.Length || cmd.Action is not ("escort" or "assault"))
                throw new ArgumentException("军令或目标无效。");
            if(cmd.Action=="escort"){Patrol([j]);return;}
            int k=Branch(j),id=Owners[j];
            var camp=camps[id];
            if(camp.Strength<=0 || battles.Any(b=>b.Camp==id) || cmd.Teams is <2 or >4 || Idle(k)<cmd.Teams)
                throw new ArgumentException("营寨已被攻打或待命兵力不足。");
            int troops=cmd.Teams*Size;
            // 相同月份、目标和兵力得到相同战果。守方有地利，损兵后可再次进攻。
            int resistance=camp.Strength+4+(month*13+id*7)%9;
            bool won=troops>=resistance;
            int loss=Math.Min(troops-1,Math.Max(1,camp.Strength*(won?10:22)/troops));
            int enemyLoss=won?camp.Strength:Math.Min(camp.Strength-1,troops/2);
            battles.Add(new(id,troops,camp.Strength,won,loss,enemyLoss));
            camps[id]=camp with {Strength=camp.Strength-enemyLoss,SafeUntil=won?month+12:0};
            soldiers[k]-=loss;
            missions.Add(new(j,true,month+2,troops-loss));
            campaign+=120*cmd.Teams;
        }
        var counter=opening.Counter;
        if(watch && counter.Gold>30000)
        {
            for(int k=0;k<2;k++)
            {
                if(soldiers[k]<capacity[k]*Size)Execute(new("hire",k));
                int target=Enumerable.Range(0,Owners.Length).FirstOrDefault(j=>Branch(j)==k && Hazard(j),-1);
                if(target>=0 && Idle(k)>0)Execute(new(Idle(k)>=2?"assault":"escort",target));
            }
        }
        else foreach(var cmd in opening.Orders.Commands??[])Execute(cmd);
        int pay=Units(0)*30+Units(1)*45;
        if(hiring+campaign>0 && hiring+campaign+pay>counter.Gold)throw new ArgumentException("镇库不足以支付招募、出征和本月军饷。");
        counter.Military=hiring+campaign+pay;
        counter.Gold-=counter.Military;
        var dangers=Owners.Select((id,j)=>new Danger(j,Hazard(j),camps[id].SafeUntil,Guard(j),NextRaid(j),
            id,camps[id].Strength==0?0:Math.Min(25,5+camps[id].Strength/3))).ToArray();
        return new(capacity,[Units(0),Units(1)],[Idle(0),Idle(1)],[..missions],dangers,hiring,campaign,pay,
            [..soldiers],[..camps],[..battles]);
    }
}

namespace TownAI;

public sealed class Inventory(int[] initial)
{
    public record ResourceStock(int[] Items,int Gold)
    {
        public int Food=>Items[0];
        public int Tool=>Items[3];
    }
    public ResourceStock ReserveStock { get; private set; } = new([600,0,0,0,0,0,0,0], 0);
    public ResourceStock WarehouseStock { get; private set; } = new(initial, 18000);

    // 结算时整体替换库存，调拨和交易只修改当月柜台中的副本。
    internal Inventory Fork()=>(Inventory)MemberwiseClone();

    public record Flow(int Start, int Reserve, int Trade, int Paid, int Store, int Made,
                       int Need, int Used, int Lack, int End, int Stored, int Spot, int Cover, int Input, int Construction, int Sent, int Received, int InTransit, int Freight,int ExportRevenue);
    public record Budget(int Start, int Tax, int Subsidy, int Upkeep, int Relief, int Trade, int End, int Programs, int Interest, int Construction, int Freight,int Maintenance,int Military);
    public record Account(Flow[] Goods, Budget Money, List<string> Errors);
    public Account Close(int mouths, Market.Sector[] sectors, int[] inputs,
                         Exchange.Settlement market, Government council, LandReport district,int comfort)
    {
        var needs=Market.Needs(mouths,council.Active(9),comfort);
        var flows=new Flow[Market.Count];
        var materials=district.Materials;
        for(int i=0;i<Market.Count;i++)
        {
            int start=WarehouseStock.Items[i], locked=ReserveStock.Items[i];
            int stored=market.Stored[i], store=stored-locked;
            int made=sectors[i].Production, need=needs[i];
            int trade=market.Stock[i]+store-start+materials[i];
            int available=market.Stock[i]+made-inputs[i];
            int used=Math.Min(need,available);
            flows[i]=new(start,locked,trade,market.Paid[i],store,made,need,used,need-used,
                         available-used,stored,market.Spot[i],market.Cover[i],inputs[i],materials[i],
                         market.Sent[i],market.Received[i],market.Transit[i],market.Freight[i],market.Revenue[i]);
        }
        int gold=WarehouseStock.Gold;
        Market.Tax(sectors,flows,council);
        int tax=sectors.Sum(s=>s.Tax), subsidy=sectors.Sum(s=>s.Subsidy);
        int upkeep=mouths*2+Math.Max(0,gold-60000)/100, relief=flows.Skip(1).Sum(f=>f.Lack)*10;
        int interest=Math.Clamp(-gold/100,0,3000);
        int end=market.Gold+tax-subsidy-upkeep-relief-council.Cost-interest-district.Maintenance;
        WarehouseStock=new(flows.Select(f=>f.End).ToArray(),end);
        ReserveStock=new(market.Stored,0);
        return new(flows,new(gold,tax,subsidy,upkeep,relief,-market.Paid.Sum(),end,council.Cost,interest,district.Gold,market.Freight.Sum(),district.Maintenance,market.Military),market.Errors);
    }
}

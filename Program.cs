using TownAI;
using System.Text.Json;

if (args.Contains("--check"))
{
    Checks.Run();
    return;
}

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddResponseCompression();
builder.WebHost.UseUrls("http://127.0.0.1:5198");
builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = 2_000_000);
builder.Logging.AddFilter("Microsoft.AspNetCore", LogLevel.Warning);
var app = builder.Build();
app.UseResponseCompression();
app.UseDefaultFiles();
app.UseStaticFiles();
app.MapGet("/result", () =>
{
    var first = new World().RunMonth(0, Orders.Default);
    var food = first.Account.Goods[0];
    return Results.Text($"河谷镇 · 七镇首月预演\n期初 {first.Before.Total} 人，月末 {first.After.Total} 人\n" +
        $"粮食 {food.Start} + {food.Made} − {food.Input} − {food.Used} = {food.End} 千克\n镇库 {first.Account.Money.End} 金\n城际成交 {first.World.Trades.Length} 笔",
        "text/plain; charset=utf-8");
});
app.MapPost("/simulate", (Simulation request) =>
{
    try { return Results.Ok(request.Replay()); }
    catch (ArgumentException e) { return Results.BadRequest(e.Message); }
});
app.Run();

using BurgerHouse.Application.Admin;
using BurgerHouse.Domain.Entities;
using BurgerHouse.Domain.Enums;
using BurgerHouse.Infrastructure.Admin;
using BurgerHouse.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;

namespace BurgerHouse.Infrastructure.Tests;

public sealed class FinanceDiscountTests : IAsyncLifetime
{
    private readonly string path = Path.Combine(Path.GetTempPath(), "finance-discount-" + Guid.NewGuid() + ".db");
    private string? postgres;
    private readonly List<string> commands = [];
    private bool capture;
    private int burgerId;
    private int drinkId;
    private static readonly DateTime Observed = new(2026, 12, 1, 12, 0, 0, DateTimeKind.Utc);
    private static DateRange Range => DateRange.FromDates(new DateTime(2026, 12, 1), new DateTime(2026, 12, 1));
    private BurgerHouseDbContext Open()
    {
        void Record(string command) { if (capture) commands.Add(command); }
        if (postgres is not null) return new PostgresContext(new DbContextOptionsBuilder<PostgresContext>()
            .UseNpgsql(postgres).LogTo(Record, [RelationalEventId.CommandExecuted]).Options, TestPersonalData.Protector);
        return new BurgerHouseDbContext(new DbContextOptionsBuilder<BurgerHouseDbContext>()
            .UseSqlite($"Data Source={path};Pooling=False").LogTo(Record, [RelationalEventId.CommandExecuted]).Options, TestPersonalData.Protector);
    }
    public async Task InitializeAsync()
    {
        postgres = PostgresLab.Create();
        await using var db = Open();
        await db.Database.MigrateAsync();
        var burger = Product.Create("finance-burger", "Burger sintético", "Receita sintética", 19.99m, 7.11m, true);
        var drink = Product.Create("finance-drink", "Bebida sintética", "Receita sintética", 10.05m, 3.33m, true);
        db.AddRange(burger, drink); await db.SaveChangesAsync();
        burgerId = burger.Id; drinkId = drink.Id;
    }
    public Task DisposeAsync()
    {
        File.Delete(path); File.Delete(path + "-wal"); File.Delete(path + "-shm");
        return Task.CompletedTask;
    }
    private async Task<Payment> Seed(BurgerHouseDbContext db, PaymentStatus status = PaymentStatus.Approved,
        bool discounted = true, bool unknownCost = false, bool zeroCost = false)
    {
        var order = new Order(4.99m, "delivery", "Cliente Sintético", "11999990000", "synthetic@example.invalid",
            "52998224725", "38400000", "Rua Sintética", "1", "Centro", "Cidade");
        var burger = new OrderItem(burgerId, 3, 19.99m, unitCost: unknownCost ? null : zeroCost ? 0m : 7.11m, saleCategory: "menu");
        var drinks = new OrderItem(drinkId, 2, 10.05m, unitCost: zeroCost ? 0m : 3.33m, saleCategory: "drinks");
        order.AddItem(burger); order.AddItem(drinks);
        if (discounted)
        {
            // DiscountAmount is the allocation of the order coupon, not an additional per-unit discount.
            burger.SetDiscount(5.13m); drinks.SetDiscount(1.54m); order.ApplyDiscount("SYNTHETIC", 6.67m);
        }
        db.Add(order); await db.SaveChangesAsync();
        var payment = new Payment(order.Id, order.Total, Guid.NewGuid().ToString(), PaymentMethod.Pix);
        if (status == PaymentStatus.Pending) { }
        else if (status == PaymentStatus.Cancelled) payment.Cancel();
        else if (status == PaymentStatus.Rejected) payment.Reject();
        else { payment.Approve(Observed); order.MarkAsReceived(); payment.RecordRefundTotal(0, Observed); }
        db.Add(payment); await db.SaveChangesAsync();
        return payment;
    }

    [Theory]
    [InlineData("0.00", "78.39", 0)]
    [InlineData("10.01", "68.38", 1)]
    [InlineData("78.39", "0.00", 0)]
    public async Task DiscountedGrossProfitAndCategoryRevenueReconcileAcrossRefunds(string refundText, string netText, int partial)
    {
        await using (var db = Open())
        {
            var payment = await Seed(db);
            var refund = decimal.Parse(refundText, System.Globalization.CultureInfo.InvariantCulture);
            if (refund > 0) { payment.Refund(refund < payment.Amount); payment.RecordRefundTotal(refund, Observed.AddMinutes(1)); await db.SaveChangesAsync(); }
        }
        await using var fresh = Open();
        capture = true;
        var service = new AdminService(fresh);
        var summary = await service.SummaryAsync(Range, default);
        // (19.99 - 7.11) * 3 + (10.05 - 3.33) * 2 - 6.67 = 45.41.
        // Gross profit is before refunds; refund events affect net revenue separately.
        Assert.Equal(45.41m, summary.GrossProfit); Assert.Equal(78.39m, summary.GrossRevenue);
        Assert.Equal(decimal.Parse(netText, System.Globalization.CultureInfo.InvariantCulture), summary.NetRevenue);
        Assert.Equal(partial, summary.PartialRefunds); Assert.Equal(1, summary.OrdersWithCost);
        Assert.Equal(1, summary.PaidOrders); Assert.Equal(78.39m, summary.AverageTicket);
        Assert.Contains(commands, sql => sql.Contains("DiscountAmount") && sql.Contains("sum(", StringComparison.OrdinalIgnoreCase));
        var categories = await service.CategoryRevenueAsync(Range, default);
        Assert.Equal(54.84m, Assert.Single(categories.Categories, row => row.Category == "menu").Revenue);
        Assert.Equal(18.56m, Assert.Single(categories.Categories, row => row.Category == "drinks").Revenue);
        Assert.Equal(4.99m, categories.DeliveryFees); Assert.Equal(0m, categories.UnallocatedPayments);
        Assert.Equal(summary.GrossRevenue, categories.GrossRevenue);
        Assert.Equal(summary.RefundedAmount, categories.RefundedAmount);
    }

    [Theory]
    [InlineData(PaymentStatus.Pending)]
    [InlineData(PaymentStatus.Cancelled)]
    [InlineData(PaymentStatus.Rejected)]
    public async Task UnpaidDiscountsDoNotChangePaidProfit(PaymentStatus status)
    {
        await using var db = Open(); await Seed(db); await Seed(db, status);
        var summary = await new AdminService(db).SummaryAsync(Range, default);
        Assert.Equal(45.41m, summary.GrossProfit); Assert.Equal(1, summary.PaidOrders); Assert.Equal(78.39m, summary.GrossRevenue);
    }

    [Fact]
    public async Task UnknownCostsStayUnknownWhileZeroCostsAreValid()
    {
        await using var db = Open(); await Seed(db, unknownCost: true);
        var unknown = await new AdminService(db).SummaryAsync(Range, default);
        Assert.Null(unknown.GrossProfit); Assert.Equal(0, unknown.OrdersWithCost);
        await Seed(db, zeroCost: true);
        var mixed = await new AdminService(db).SummaryAsync(Range, default);
        Assert.Equal(73.40m, mixed.GrossProfit); Assert.Equal(1, mixed.OrdersWithCost); Assert.Equal(2, mixed.PaidOrders);
    }

    [Fact]
    public async Task OrdersWithoutCouponsKeepFullItemMarginExcludingFreight()
    {
        await using var db = Open(); await Seed(db, discounted: false);
        var summary = await new AdminService(db).SummaryAsync(Range, default);
        Assert.Equal(52.08m, summary.GrossProfit); Assert.Equal(85.06m, summary.GrossRevenue);
    }
}

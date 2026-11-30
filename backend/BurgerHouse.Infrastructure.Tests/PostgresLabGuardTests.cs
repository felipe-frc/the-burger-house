using BurgerHouse.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace BurgerHouse.Infrastructure.Tests;

public sealed class PostgresLabGuardTests
{
    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData(" ")]
    public void RequiredPostgresRejectsMissingConfiguration(string? connection)
    {
        var error = Assert.Throws<InvalidOperationException>(() => PostgresLab.Settings(connection, required: true));
        Assert.Contains("SQLite fallback is disabled", error.Message);
    }

    [Fact]
    public void DefaultSuiteStillAllowsSqliteWithoutPostgresConfiguration() =>
        Assert.Null(PostgresLab.Settings(null, required: false));

    [Theory]
    [InlineData("Host=example.invalid;Database=tbh_migration_lab")]
    [InlineData("Host=127.0.0.1;Database=another_database")]
    public void GateRejectsNonLabConnections(string connection) =>
        Assert.Throws<InvalidOperationException>(() => PostgresLab.Settings(connection, required: true));

    [Fact]
    public void RequiredPostgresRejectsARealSqliteProvider()
    {
        using var sqlite = new BurgerHouseDbContext(
            new DbContextOptionsBuilder<BurgerHouseDbContext>().UseSqlite("Data Source=:memory:").Options,
            TestPersonalData.Protector);
        Assert.Throws<InvalidOperationException>(() => PostgresLab.RequireProvider(sqlite, required: true));
        PostgresLab.RequireProvider(sqlite, required: false);
    }

    [Fact]
    public void GateAcceptsNpgsqlWithoutOpeningAnUnrelatedDatabase()
    {
        const string connection = "Host=127.0.0.1;Database=tbh_migration_lab;Username=synthetic";
        Assert.NotNull(PostgresLab.Settings(connection, required: true));
        using var postgres = PostgresLab.Open(connection);
        PostgresLab.RequireProvider(postgres, required: true);
    }
}

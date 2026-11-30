using BurgerHouse.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

internal static class PostgresLab
{
    internal static string? Create()
    {
        var settings = Settings(Environment.GetEnvironmentVariable("TBH_POSTGRES_FLOW"),
            Environment.GetEnvironmentVariable("TBH_REQUIRE_POSTGRES") == "1");
        if (settings is null) return null;
        settings.SearchPath = "flow_" + Guid.NewGuid().ToString("N");
        settings.Pooling = false; // Each case owns a different schema and connection string.
        using var connection = new Npgsql.NpgsqlConnection(settings.ConnectionString);
        connection.Open();
        using var create = new Npgsql.NpgsqlCommand("CREATE SCHEMA " + settings.SearchPath, connection);
        create.ExecuteNonQuery();
        var pgConnection = settings.ConnectionString;
        using var context = new PostgresContext(new DbContextOptionsBuilder<PostgresContext>()
            .UseNpgsql(pgConnection).Options, TestPersonalData.Protector);
        RequireProvider(context, required: true);
        context.Database.Migrate();
        return pgConnection;
    }

    internal static Npgsql.NpgsqlConnectionStringBuilder? Settings(string? connection, bool required)
    {
        if (string.IsNullOrWhiteSpace(connection))
        {
            if (required)
                throw new InvalidOperationException("TBH_POSTGRES_FLOW is required; SQLite fallback is disabled by TBH_REQUIRE_POSTGRES=1.");
            return null;
        }
        var settings = new Npgsql.NpgsqlConnectionStringBuilder(connection);
        if (settings.Host != "127.0.0.1" || settings.Database != "tbh_migration_lab")
            throw new InvalidOperationException("Expected the loopback PostgreSQL migration lab.");
        return settings;
    }

    internal static void RequireProvider(DbContext context, bool? required = null)
    {
        if ((required ?? Environment.GetEnvironmentVariable("TBH_REQUIRE_POSTGRES") == "1") &&
            !context.Database.IsNpgsql())
            throw new InvalidOperationException("The PostgreSQL gate requires the Npgsql provider; SQLite fallback is forbidden.");
    }

    internal static PostgresContext Open(string connection)
    {
        var context = new PostgresContext(
            new DbContextOptionsBuilder<PostgresContext>().UseNpgsql(connection).Options, TestPersonalData.Protector);
        RequireProvider(context, required: true);
        return context;
    }
}

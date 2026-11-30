using System.Net;
using System.Reflection;
using System.Text;
using BurgerHouse.Api.Controllers;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Testing;

namespace BurgerHouse.Api.Tests;

public sealed class RequestForgeryPolicyTests : IAsyncLifetime
{
    private readonly string isolatedRoot = Path.Combine(Path.GetTempPath(), $"burger-csrf-test-{Guid.NewGuid():N}");
    private string database => Path.Combine(isolatedRoot, "csrf.db");
    private WebApplicationFactory<Program> app = null!;
    private HttpClient client = null!;

    public Task InitializeAsync()
    {
        Directory.CreateDirectory(isolatedRoot);
        var pgConnection = TestDatabase.PrepareOperational(database);
        app = new WebApplicationFactory<Program>().WithWebHostBuilder(builder =>
        {
            builder.UseEnvironment("IntegrationTest");
            builder.UseSetting("Privacy:EncryptionKey", TestPersonalData.Key);
            builder.UseSetting("Database:Provider", pgConnection == null ? "Sqlite" : "PostgreSQL");
            builder.UseSetting("ConnectionStrings:DefaultConnection", pgConnection ?? $"Data Source={database}");
            builder.UseSetting("Admin:DataProtectionPath", Path.Combine(isolatedRoot, "keys"));
            builder.UseSetting("AZURE_TRANSLATION_ENABLED", "false");
            builder.UseSetting("PagBank:Token", "test-placeholder");
            builder.UseSetting("PagBank:RedirectUrl", "https://example.invalid/");
            builder.UseSetting("PagBank:NotificationUrl", "https://example.invalid/webhook");
            builder.UseSetting("Cors:AllowedOrigins:0", "https://example.invalid");
        });
        client = app.CreateClient(new WebApplicationFactoryClientOptions { BaseAddress = new Uri("https://localhost") });
        return Task.CompletedTask;
    }

    public async Task DisposeAsync()
    {
        client.Dispose();
        await app.DisposeAsync();
        if (Directory.Exists(isolatedRoot))
            Directory.Delete(isolatedRoot, recursive: true);
    }

    [Fact]
    public void CookieAuthenticatedOwnerControllersAlwaysEnforceAntiforgeryAndNeverIgnoreIt()
    {
        var apiAssembly = typeof(CheckoutController).Assembly;
        var ownerControllers = apiAssembly.GetTypes()
            .Where(type => typeof(ControllerBase).IsAssignableFrom(type) && !type.IsAbstract)
            .Where(type => type.GetCustomAttributes<AuthorizeAttribute>(inherit: true)
                .Any(attr => string.Equals(attr.Policy, "Owner", StringComparison.Ordinal)))
            .ToArray();

        Assert.NotEmpty(ownerControllers);

        foreach (var controller in ownerControllers)
        {
            Assert.True(
                controller.GetCustomAttribute<AutoValidateAntiforgeryTokenAttribute>(inherit: true) is not null,
                $"{controller.Name} is cookie-authenticated (Policy=Owner) and must enforce AutoValidateAntiforgeryToken.");

            Assert.Null(controller.GetCustomAttribute<IgnoreAntiforgeryTokenAttribute>(inherit: true));

            foreach (var postAction in controller.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly)
                .Where(method => method.GetCustomAttribute<HttpPostAttribute>(inherit: true) is not null))
            {
                Assert.Null(postAction.GetCustomAttribute<IgnoreAntiforgeryTokenAttribute>(inherit: true));
            }
        }
    }

    [Fact]
    public void EveryHttpPostActionDeclaresExplicitAntiforgeryPolicy()
    {
        var apiAssembly = typeof(CheckoutController).Assembly;
        var controllers = apiAssembly.GetTypes()
            .Where(type => typeof(ControllerBase).IsAssignableFrom(type) && !type.IsAbstract);

        var postActions = controllers.SelectMany(controller =>
            controller.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly)
                .Where(method => method.GetCustomAttribute<HttpPostAttribute>(inherit: true) is not null)
                .Select(method => (Controller: controller, Method: method)))
            .ToArray();

        Assert.NotEmpty(postActions);

        foreach (var (controller, method) in postActions)
        {
            var hasAntiforgery =
                controller.GetCustomAttribute<AutoValidateAntiforgeryTokenAttribute>(inherit: true) is not null ||
                controller.GetCustomAttribute<ValidateAntiForgeryTokenAttribute>(inherit: true) is not null ||
                method.GetCustomAttribute<AutoValidateAntiforgeryTokenAttribute>(inherit: true) is not null ||
                method.GetCustomAttribute<ValidateAntiForgeryTokenAttribute>(inherit: true) is not null;

            var ignoresAntiforgery =
                controller.GetCustomAttribute<IgnoreAntiforgeryTokenAttribute>(inherit: true) is not null ||
                method.GetCustomAttribute<IgnoreAntiforgeryTokenAttribute>(inherit: true) is not null;

            Assert.True(
                hasAntiforgery ^ ignoresAntiforgery,
                $"{controller.Name}.{method.Name} must declare either antiforgery validation or an explicit stateless IgnoreAntiforgeryToken policy.");
        }
    }

    [Fact]
    public async Task CookieEndpointRejectsMissingAntiforgeryWhileStatelessEndpointsEnforceTheirOwnTrustModel()
    {
        // 1. Cookie-session Owner endpoint MUST reject POST without X-CSRF-TOKEN (400 Bad Request)
        using var loginPayload = new StringContent("{\"email\":\"owner@example.invalid\",\"password\":\"invalid\"}", Encoding.UTF8, "application/json");
        var ownerLoginWithoutCsrf = await client.PostAsync("/api/admin/auth/login", loginPayload);
        Assert.Equal(HttpStatusCode.BadRequest, ownerLoginWithoutCsrf.StatusCode);

        // 2. Checkout requires X-Order-Access header (404 without it, never 400 CSRF)
        var checkoutWithoutToken = await client.PostAsync("/api/checkout/1", content: null);
        Assert.Equal(HttpStatusCode.NotFound, checkoutWithoutToken.StatusCode);

        // 3. Courier tracking (POST/PUT/DELETE) requires Authorization: Bearer (401 without it, never 400 CSRF)
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsync("/api/courier/tracking/1", content: null)).StatusCode);
        using var posPayload = new StringContent("{\"latitude\":-26.99,\"longitude\":-48.63,\"accuracy\":10}", Encoding.UTF8, "application/json");
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PutAsync("/api/courier/tracking/1", posPayload)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.DeleteAsync("/api/courier/tracking/1")).StatusCode);

        // 4. PagBank webhook requires valid ECDSA signature (401 without valid signature, never 400 CSRF)
        using var webhookPayload = new StringContent("{\"id\":\"ORDE_TEST\",\"charges\":[]}", Encoding.UTF8, "application/json");
        var unsignedWebhook = await client.PostAsync("/api/webhooks/pagbank", webhookPayload);
        Assert.Equal(HttpStatusCode.Unauthorized, unsignedWebhook.StatusCode);

        // 5. Privacy request requires X-Order-Access bound to OrderId (404 without it)
        using var privacyPayload = new StringContent("{\"id\":\"98a94be4-7516-48b2-9173-83455dd68ab3\",\"orderId\":1,\"kind\":\"access\",\"correction\":null}", Encoding.UTF8, "application/json");
        var privacyWithoutToken = await client.PostAsync("/api/privacy/requests", privacyPayload);
        Assert.Equal(HttpStatusCode.NotFound, privacyWithoutToken.StatusCode);

        // 6. Public Orders endpoints reject cross-site HTML form-encoded POSTs (415 Unsupported Media Type)
        using var formCreate = new FormUrlEncodedContent([new KeyValuePair<string, string>("customerName", "CrossSite")]);
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, (await client.PostAsync("/api/orders", formCreate)).StatusCode);
        using var formQuote = new FormUrlEncodedContent([new KeyValuePair<string, string>("customerName", "CrossSite")]);
        Assert.Equal(HttpStatusCode.UnsupportedMediaType, (await client.PostAsync("/api/orders/quote", formQuote)).StatusCode);
    }
}

using System.Reflection;
using BurgerHouse.Api.Controllers;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BurgerHouse.Api.Tests;

public sealed class RequestForgeryPolicyTests
{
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
}

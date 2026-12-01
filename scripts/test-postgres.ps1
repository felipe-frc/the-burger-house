[CmdletBinding()]
param(
    [ValidateSet('Debug', 'Release')][string]$Configuration = 'Release',
    [string]$ResultsDirectory,
    [string]$ArtifactsPath,
    [switch]$NoBuild
)

$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
if ([string]::IsNullOrWhiteSpace($env:TBH_POSTGRES_FLOW)) {
    throw 'TBH_POSTGRES_FLOW is required for this gate. SQLite fallback is forbidden.'
}
if (!$ResultsDirectory) { $ResultsDirectory = Join-Path $repo 'test-results/postgres' }
# Never accept stale reports from a previous invocation or remove an existing result.
$run = Join-Path $ResultsDirectory ('run-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run -Force | Out-Null
$classes = @(
    'AdminAgendaServiceTests', 'FinanceDiscountTests', 'OrderPricingTests', 'OwnerTeamAndTrackingTests',
    'ProductBatchTests', 'PagBankPaymentReconciliationServiceTests',
    'PrivacyModuleTests', 'StorefrontFlowTests', 'AdminSecurityTests', 'PostgresLabGuardTests'
)
$filter = ($classes | ForEach-Object { 'FullyQualifiedName~' + $_ }) -join '|'
$testArguments = @('test', (Join-Path $repo 'backend/BurgerHouse.sln'),
    '--configuration', $Configuration, '--no-restore', '--filter', $filter,
    '--logger', 'trx', '--results-directory', $run)
if ($NoBuild) { $testArguments += '--no-build' }
if ($ArtifactsPath) { $testArguments += @('--artifacts-path', $ArtifactsPath) }
$previousRequired = $env:TBH_REQUIRE_POSTGRES
$previousSandbox = $env:TBH_EXTERNAL_SANDBOX
try {
    $env:TBH_REQUIRE_POSTGRES = '1'
    $env:TBH_EXTERNAL_SANDBOX = '0'
    Write-Output 'PostgreSQL gate: Npgsql is mandatory; SQLite fallback and external PagBank tests are disabled.'
    & dotnet @testArguments
    if ($LASTEXITCODE -ne 0) { throw "PostgreSQL integration tests failed (exit $LASTEXITCODE). Reports: $run" }
    $observed = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    $passed = 0
    foreach ($file in Get-ChildItem -LiteralPath $run -Filter '*.trx') {
        [xml]$report = Get-Content -LiteralPath $file.FullName -Raw
        $counters = $report.TestRun.ResultSummary.Counters
        if ([int]$counters.failed -ne 0 -or [int]$counters.notExecuted -ne 0) {
            throw "The PostgreSQL gate contains failed or unexecuted tests. Reports: $run"
        }
        $passed += [int]$counters.passed
        foreach ($definition in $report.TestRun.TestDefinitions.UnitTest) {
            if ($definition.TestMethod.className) {
                [void]$observed.Add(($definition.TestMethod.className -split '\.')[-1])
            }
        }
    }
    foreach ($class in $classes) {
        if (!$observed.Contains($class)) { throw "Required test class was not collected: $class. Reports: $run" }
    }
    if ($passed -eq 0) { throw "No tests passed. Reports: $run" }
    Write-Output "PostgreSQL gate passed: $passed tests, all required classes collected. Reports: $run"
} finally {
    $env:TBH_REQUIRE_POSTGRES = $previousRequired
    $env:TBH_EXTERNAL_SANDBOX = $previousSandbox
}

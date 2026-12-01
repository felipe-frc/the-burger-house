# Administrative functional homologation

1 December 2026. Base: main `ff43ef7`. Scope: the seven existing administrative corrections in the `homologation-main` worktree, dependency remediation and their functional validation. No future administrative package, schema migration, redesign or production operation is included.

## Environment and dependency remediation

The system installation exposed SDKs 8.0.413 and 9.0.315. SDK **10.0.404** already existed in the ignored local validation directory and its executable had a valid Microsoft signature. Setting the validation process's `DOTNET_ROOT` and prepending that directory to its `PATH` selected **10.0.404** from the project directory, matching the unchanged `global.json`. No SDK was reinstalled or removed, and no permanent user/system PATH or PowerShell profile change was applied. Restore, Release compilation and local publication use that selected SDK. Publication creates an artifact only.

Activation used from the existing `homologation-main` worktree (local environment, not a repository dependency):

```powershell
$env:DOTNET_ROOT = (Resolve-Path ../package02/sdk).Path
$env:PATH = "$env:DOTNET_ROOT;$env:PATH"
dotnet --version # 10.0.404
```

The root dependency path was `eslint@9.39.5 → cross-spawn@7.0.6`. [GHSA-ghv9-86vm-4v8m / CVE-2026-137199](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) is a critical Windows batch-file argument injection advisory. Its affected 7.x range is `>=7.0.0 <7.1.0`; 7.1.0 is patched. The existing ESLint range `^7.0.6` accepts **7.1.2**, so a targeted lockfile refresh changed only cross-spawn's version, URL and integrity. No manifest, override or unrelated package changed. ESLint's major upgrade in Dependabot PR #24 was unnecessary; no Dependabot PR was merged or closed.

The package is a development dependency and is not shipped in the static storefront/Owner package. Its Windows tooling exposure still justified remediation. Clean `npm ci` succeeded in root, frontend and Owner, followed by the unchanged three-scope npm and transitive NuGet audit gates.

## Functional changes and evidence

### Finance

`DiscountAmount` is an amount allocated to the whole historical order line, not a unit discount. Coupon creation already allocates the order discount across eligible lines. Gross margin therefore subtracts each recorded allocation once; it must neither multiply the discount by quantity nor subtract the order header discount again. Historical unit costs, quantity, unknown-cost exclusion and freight exclusion remain unchanged.

Eight regression cases execute the real EF Core query with SQLite and PostgreSQL. They create their own product records rather than relying on provider-specific seed IDs. The tests capture executed relational commands and check that the discount participates in the SQL aggregate.

Explicit example: `(19.99 − 7.11) × 3 + (10.05 − 3.33) × 2 − 6.67 = 45.41`. Item revenue is 73.40; adding freight 4.99 reconciles category revenue with the 78.39 charge. Refunds of 10.01 and 78.39 produce net revenues 68.38 and 0.00. The existing **gross** item-margin metric remains before refund events; dated refunds affect NetRevenue separately. This does not infer returned inventory or a recovered historical cost. Pending/cancelled/rejected payments, null costs, zero costs and undiscounted orders are covered.

### Menu

The existing image/error resets, cancel handling, required trimmed description and paired translation validation remain. The real browser tests both native empty-field validation and whitespace-only description rejection, bilingual validation, creation, cancelling/reopening another product, cleared image errors, valid upload/removal, reload and the corresponding public catalog/image updates. No product schema changed.

### Team

The existing day/revision and month keys remain. Refreshing after a write keeps the existing data mounted so a draft in another form survives. A write stays busy until the authoritative updated revision is loaded, preventing another save with an obsolete revision. Switching day/competence asks before discarding dirty forms. Journal defaults reset to the selected competence.

Component tests reproduce draft loss, premature save enablement and unconfirmed competence changes. The real PostgreSQL browser flow creates a collaborator, saves and edits a schedule through revision 2, verifies Brasília-to-UTC time conversion, changes status, records/reloads a journal and checks competence switching. No collaborator login/RBAC feature was introduced.

### Notifications

The existing FIFO now has an active-lifetime abort scope. Unsent writes are cancelled after deactivation/unmount; an already committed server write is not claimed to be reversible. Reads in flight are invalidated before writes and authoritative polling resumes after the queue drains. A mutation error survives a successful poll and can be cleared by an explicit retry or a new batch.

Behavioral tests cover simultaneous archives, sequential processing, continued execution after a failure, error visibility, stale reads, unmount cancellation and undo before dispatch. The real browser undoes one scheduled archive, then archives two synthetic notifications and verifies their absence after an API restart. Synthetic notification customers have a separate identity from the existing customer-history fixture.

### Agenda and CSV

Frontend limits match the domain's trimmed 200-character title and 2000-character description/notes limits. Field errors are visible and associated with their inputs. Native tests include exact boundaries and the São Paulo midnight boundary at 03:00 UTC. The real browser executes create/edit/delete, repeats creation idempotently, rejects a stale revision with HTTP 409, and retains the existing explicit legacy import scenario.

CSV downloads prepend one UTF-8 BOM. Existing separators, numeric formatting, quoted fields, quote escaping and formula neutralization remain. Tests verify accented text, embedded separators/CRLF/quotes, dangerous formula prefixes and the exact BOM bytes `EF BB BF`; Chromium also downloads and inspects the actual report CSV. No claim of manually opening Microsoft Excel is made.

## Actual PostgreSQL browser boundary

The existing Owner browser script runs its production Vite builds and official packaging verification, an isolated .NET Release API and PostgreSQL 18.1 on loopback. A synthetic fixture is imported into a new test schema; the API's provider/database and isolation metadata are verified. Business API calls go through to the real controllers/services/database, without mocked responses. Checkout/provider routes and other origins stay blocked.

The gateway's self-signed certificate is accepted only by these disposable Playwright contexts; machine trust and application TLS configuration are unchanged. Cookies remain Secure/HttpOnly/SameSite Strict, missing CSRF is rejected and logout revokes access. Multi-order selectors identify the intended order. Diagnostic failures retain a redacted first line and source location, while cleanup terminates the owned API before closing the browser.

The successful scenario includes Overview, Orders, Kitchen, Dispatch, Delivery with emulated courier position, Menu/public catalog, Customers, Finance/Reports/CSV, Inventory, Team, Agenda, Notifications and Settings. State is checked again after restarting the API. Axe recorded zero violations and no horizontal overflow at 320, 390, 768, 1024 and 1440 px; storefront axe also recorded zero violations. The owned PostgreSQL cluster stopped cleanly.

## Validation record

- Shared contracts and React behavior: **58 passed**; native storefront: **31 passed**; native Owner: **77 passed**; legacy: **174 passed**.
- Policies/network: **21 passed**; coverage aggregation: **3 passed**. Existing module floors are unchanged and passed.
- Backend SQLite: **761 passed**, **one existing external sandbox test skipped** because external provider execution is disabled. No real provider operation is claimed.
- Required PostgreSQL gate: **178 passed**, including all required classes and the eight finance regressions, with no SQLite fallback.
- Real Owner/PostgreSQL browser script: **passed**, with 20 recorded milestones, API restart persistence and the responsive/axe checks above.
- Final official-package Playwright/axe gate: storefront **102 passed**, **18 existing justified skips**; Owner **105 passed**, with zero retries. Both CSV/BOM and paired-translation browser contracts passed without dropping their original assertions.
- Measured line coverage: shared contracts **83.41%**, loaded storefront modules **99.02%**, loaded Owner modules **82.53%**, backend **6,499/7,721 (84.17%)** across 106 measured files excluding migrations/tools. These are scoped measurements, not whole-interface coverage; loading additional calendar code changes the Owner aggregate's denominator.
- Lint, both typechecks, .NET restore/Release build/local publication, actionlint, workflow permissions policy, npm and NuGet gates: **passed**.

The initial new finance fixture's PostgreSQL foreign-key failure and browser harness certificate/selector/fixture failures were diagnosed locally and corrected before publication. Two existing Owner browser expectations also needed alignment: the CSV test now checks the BOM before retaining its exact original body assertion; the product test supplies the required translation pair and additionally checks both persisted fields. No existing scenario or business assertion was removed. Failed attempts are not counted as approved runs. No timeout/retry or security/coverage threshold was increased.

### Local CodeQL limit

The existing Windows CLI is **2.27.6**, matching the pinned CI bundle. A bounded JavaScript extraction used one thread and 2048 MiB. Database initialization completed, but Java AutoBuild remained at "Single-threaded extraction" from 10:56:26 until interruption at 11:04:29, with **zero TRAP files** and no query/SARIF completion. The process snapshot showed a largely idle extractor; the internal blocking cause was not established. Available host memory at interruption was approximately 1.58 GiB. Only the verified owned extractor was stopped. C# query execution was not attempted locally under those host constraints. Neither language is claimed as a successful new local CodeQL query run.

The controlled alternative is the existing full-analysis Linux CI, after applicable local checks pass. Its published SARIF must be checked for version/configuration, successful invocation, complete scope and finding identities on the actual PR commit. No scanner exception, query exclusion, incremental substitute or additional CI mechanism was introduced. The existing full-analysis workflow/gate, contextual CSRF review and four exact historical Gitleaks exceptions remain unchanged.

Staged-source Gitleaks and the publication/history policy passed before creating commits; all 820 index entries had zero publication blockers. The unchanged negative-gate command also passed: invalid hooks/types, a synthetic token, a broken contract and an axe violation were rejected as expected, with zero retries. Full-history scanning runs again on the final commits before pushing. Manual conventional merge belongs to the maintainer; post-merge main checks must pass before closing this stage. No deployment or production mutation is authorized by this record.

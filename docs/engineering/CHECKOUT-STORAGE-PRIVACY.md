# Checkout recovery and storage privacy

PR #25 consolidation, 30 November 2026. Base main: `70f7fe80cd670f363ebe04acd29759596557fbca`; original PR head: `90d99b1d9e1381b3b9dbcd224d256a11e32d087e`. Scope: quality/security changes after PR #19. The historical [baseline](BASELINE.md) and [runtime/PostgreSQL record](RUNTIME-POSTGRES-GATE.md) remain unchanged.

## Reproduced causes

The [original browser run](https://github.com/felipe-frc/the-burger-house/actions/runs/46501784725/job/142141807096) had four failures in two journeys, desktop/mobile. Its JSON, screenshots, error-context and traces were examined.

1. `readCheckoutDraft()` consumed its record on the first read. App initialization checked the draft to open the drawer; the hook then found nothing. `useRef(readCheckoutDraft())` also evaluated its argument on every render. The original package reproduced the missing form in both projects; the regression test proved unequal consecutive reads.
2. `readSession()` migrated the shared pending record during cart reads. A sibling tab could rewrite a stale copy after the paid tab cleared it. The original trace showed the approved overlay intercepting the menu click after reload. Its negative heading assertion could pass before hydration. Controlled interleaving against the original package reproduced resurrection in both projects; a deterministic unit test reproduced the same race.
3. WhatsApp sharing required the session reference to remain unchanged during a fresh backend confirmation. Every repeated Approved response replaced that reference, cancelling legitimate sharing. A hook test reproduced this failure. Reconfirmation now preserves an already-settled session's identity; wrong order, amount or Pending status still prevents sharing.

No timeout was increased or retry added. The original journeys remain, with stronger assertions. The payment/cart case waits for the hydrated cart control and verifies absence of the overlay after reload.

## Recovery and data lifecycle

Readers project validated state without consuming drafts, rewriting recovery or promoting it into sessionStorage. Draft initialization is lazy. Reading completion markers never expires/rewrites the basket. The marker only prevents reopening a settled purchase; the backend alone proves payment approval.

Explicit migration runs before React mounts, including the rights page. It strips legacy personal fields, preserves valid metadata/payment capabilities, and removes invalid, expired or completed records. A second migration does not rewrite unchanged records. Back navigation preserves the active in-memory form.

| Data | Storage/purpose | Lifecycle |
|---|---|---|
| Name, phone, email, CPF | Active form memory; existing order API | Not persisted in draft; re-enter after pre-order reload |
| CEP, address, general observation | Form/confirmation memory and submitted backend order | Excluded from persisted draft/payment projections; live confirmation can display/share them |
| Step, fulfillment, timestamp | Per-basket sessionStorage metadata | 30 minutes; review reload returns to identification |
| Cart products, quantities, extras, item customization | Independent localStorage baskets | 30-minute idle expiry; existing pending window extends to 24 hours |
| Purchase identity, variant snapshot, amounts | Minimal payment recovery | Required for correlation and exact quantity subtraction; existing 24-hour window; cleared on confirmed settlement |
| Order/payment IDs and access capability | Tab recovery plus shared pending record for recovery in another tab | Order-scoped capability, seven-day backend validity; browser pending recovery limited to 24 hours |
| Minimal rights/receipt proof | sessionStorage: order ID and capability only | Tab-scoped and subject to backend expiry; no persisted full receipt/customer profile |
| Applied-order markers | Basket completion metadata | Retained after item expiry, preventing duplicate settlement; never used to display Approved |

Item customization notes remain part of the existing variant identity used for settlement. They can contain voluntarily entered personal information; this is not a claim that every stored string is non-personal. General observations and identification/address fields are not duplicated in recovery. No embedded key, cosmetic encryption or scanner-only obfuscation was introduced.

Before submission no authorized backend draft exists from which to recover identity/address. The existing payment endpoint returns status/amount, not a customer summary. Adding a personal-data endpoint would expand API and collection scope. Recovery still supports provider retry, approved summaries and rights proof. After a pending reload, the summary can omit address/general notes already held by the restaurant; its items/amounts remain shareable. A verified business contact is still required; tests mock that configuration without changing production contact settings.

Capability headers, order/amount correlation, uncertain-submission protection, idempotent settlement, selective quantities, independent baskets, payment return/retry, delivery/pickup and CEP lookup remain. No financial/authentication contract, migration, CSS or asset changed.

## Controlled gateway

The existing controlled-payment file exports its gateway without launching Chromium on import. Its destination is literal `127.0.0.1` and a validated numeric port. Request targets/Host headers cannot replace it. The native HTTP client never follows redirects; 3xx is rejected. Only required Content-Type and X-Order-Access headers are forwarded. The ASP.NET test bridge forwards the same capability instead of dropping it.

Three tests use actual ephemeral loopback listeners: reject invalid origins/ports, exercise an adversarial absolute-form target, verify method/body/query/proof and cookie omission, and prove zero calls to a redirect destination. They join the existing policies command. The opt-in controlled-provider flow exercises real local API/SQLite and a synthetic signed webhook, never external PagBank.

## Proportional consolidation

- Preserve builds, SQLite, real PostgreSQL 18, lint/types, measured coverage floors, Playwright/axe, audits, publication policy, Gitleaks, CodeQL, dependency review, Dependabot, SHA pins, minimum permissions and manual deployment.
- Remove six inactive public antiforgery exemptions and the reflection test requiring an exemption on every public POST. Preserve Owner validation, its structural guard and real HTTP tests. See [full-analysis/contextual review](CODEQL-CSRF-REVIEW.md).
- Replace duplicated per-finding Git blob registries with one source/control snapshot, preserving exact finding identity and fail-closed review. No new scanner exception/query-wide exclusion.
- Keep small validators for controls not supplied natively: full-result SARIF severity, meaningful browser collection and measured per-module coverage. No new validation framework or dependency.
- Treat incomplete NuGet audit warnings as failures. A regression fixture proved they were previously accepted; restore now fails on `NU1900`, which Microsoft defines as unavailable or invalid vulnerability data. No warning is converted into a clean vulnerability report.
- Disable pooling only in the CSRF test's disposable SQLite connection. Its disposal had failed on Windows. A timed-out maintenance-host test terminates its owned child before cleanup; its timeout/assertions are unchanged.

The four `.gitleaksignore` entries are unchanged. Their exact historical fingerprints were checked against `bf48430`: all four values are Git blob IDs, not credentials. Full-history scanning and synthetic-token detection remain enabled.

## Validation record

Pickup draft, delivery draft and multi-tab settlement passed three independent repetitions in desktop/mobile: **18/18**, zero retries. Before correction, the original draft cases and controlled stale-read cases failed. Unit tests cover read purity, idempotent migration, personal-data removal, expiry, independent baskets, settlement markers, authorized WhatsApp sharing and rejection of wrong order/amount/status.

Backend SQLite: **753/753** (Domain 142, Application 49, Infrastructure 318, API 244). The count is one below the previous 754 because one redundant reflection-only test was removed; no behavioral case was dropped. Initial fixture disposal failures were corrected and the full suite passed. The interrupted resource-heavy first run and initial CodeQL extraction are not reported as passed.

PostgreSQL 18: **170/170**, including all required classes and no fallback. Controlled Chromium/API/SQLite delivery and pickup, signed webhook and restart recovery: **2/2**. Contract/hook suites: **52/52**; native frontend **31/31**, Owner **72/72**; legacy **174/174**; policy/network tests **21/21**, coverage aggregation **3/3**. Lint and both typechecks passed; official production builds and package verification passed.

Measured line coverage: shared contracts **83.41%**, loaded frontend modules **99.02%**, loaded Owner services **89.39%**; backend union **6,499/7,721 (84.17%)** over 106 measured files, excluding migrations/tools. These are scoped measurements, not whole-interface coverage. Every existing per-module floor passed unchanged, including cart storage **93.33%** against **90%**.

The final official-package browser run passed **207/207** executed cases: storefront **102**, Owner **105**, with **18** existing justified storefront exclusions and zero retries. Playwright and axe checks remained enabled. The existing negative-gate command also passed: conditional hook, invalid TypeScript, synthetic token, broken contract and axe violation were all rejected as expected.

Audits npm (three scopes) and NuGet (transitive) reported no advisories. Gitleaks found no secret in 241 available commits before these new commits or in the staged diff, including new tests. The four historical exceptions remain exact. Actionlint, workflow policy, publication/history policy and diff checks passed. Remote confirmation is available in the [existing PR checks](https://github.com/felipe-frc/the-burger-house/pull/25/checks); local CodeQL resource limits are recorded in the contextual review. Raw artifacts remain ignored; no private evidence or credentials are committed.

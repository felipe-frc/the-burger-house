import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Six contextual CSRF reviews, not a query-wide exception. See CODEQL-CSRF-REVIEW.md.
// One normalized source snapshot replaces the per-result Git blob registries.
const reviewedPaths = [
  "backend/BurgerHouse.Api.Tests/RequestForgeryPolicyTests.cs",
  "backend/BurgerHouse.Api/Admin/AdminSecurity.cs",
  "backend/BurgerHouse.Api/BurgerHouse.Api.csproj",
  "backend/BurgerHouse.Api/Controllers/AdminAuthController.cs",
  "backend/BurgerHouse.Api/Controllers/CheckoutController.cs",
  "backend/BurgerHouse.Api/Controllers/DeliveryTrackingController.cs",
  "backend/BurgerHouse.Api/Controllers/OrdersController.cs",
  "backend/BurgerHouse.Api/Controllers/PagBankWebhooksController.cs",
  "backend/BurgerHouse.Api/Privacy/PrivacyModule.cs",
  "backend/BurgerHouse.Api/Program.cs",
  "backend/BurgerHouse.Api/Security/PublicOrderAccess.cs",
  "backend/BurgerHouse.Api/appsettings.json",
  "backend/BurgerHouse.Application/Orders/CreateOrder/CreateOrderHandler.cs",
  "backend/BurgerHouse.Application/Orders/CreateOrder/CreateOrderRequest.cs",
  "backend/BurgerHouse.Infrastructure/Admin/DeliveryTrackingService.cs",
  "backend/BurgerHouse.Infrastructure/Orders/OrderPricingService.cs",
  "backend/BurgerHouse.Infrastructure/Payments/PagBank/PagBankWebhookSignatureValidator.cs"
];
const reviewedSnapshot = '244a596bbf132d7b5fd8a5ef0d771b57200f4d6f7334fbf0bd9e605259c0b4b3';
const entries = [
  ["backend/BurgerHouse.Api/Controllers/DeliveryTrackingController.cs", "Start", "a8ee0421f4f16b0f:1", "33"],
  ["backend/BurgerHouse.Api/Controllers/CheckoutController.cs", "CreateCheckoutAsync", "f615d4080f8303a2:1", "33"],
  ["backend/BurgerHouse.Api/Controllers/OrdersController.cs", "Quote", "b70cc0107d55c08e:1", "33"],
  ["backend/BurgerHouse.Api/Controllers/OrdersController.cs", "CreateAsync", "26831113779a7636:1", "53"],
  ["backend/BurgerHouse.Api/Controllers/PagBankWebhooksController.cs", "Receive", "486121a5257f5563:1", "33"],
  ["backend/BurgerHouse.Api/Privacy/PrivacyModule.cs", "Submit", "4bad5578d472719d:1", "33"]
];
const root = fileURLToPath(new URL('../../', import.meta.url));
function sourceMatches() {
  try {
    const hash = createHash('sha256');
    for (const path of reviewedPaths) hash.update(path + '\0').update(readFileSync(resolve(root, path), 'utf8').replace(/\r\n/g, '\n')).update('\0');
    return hash.digest('hex') === reviewedSnapshot;
  } catch { return false; }
}
export function createReviewMatcher({ verifySource = sourceMatches } = {}) {
  const seen = new Set();
  let approvedSource;
  return (run, item, rule, score) => {
    if (run.tool?.driver?.name !== 'CodeQL' || rule.id !== 'cs/web/missing-token-validation' || item.ruleId !== rule.id || score !== 8.8 || item.locations?.length !== 1) return false;
    const location = item.locations[0]?.physicalLocation?.artifactLocation;
    if (location?.uriBaseId !== '%SRCROOT%') return false;
    const review = entries.find(([path, method, lineHash, column]) => path === location.uri &&
      item.message?.text === `Method '${method}' handles a POST request without performing CSRF token validation.` &&
      item.partialFingerprints?.primaryLocationLineHash === lineHash && item.partialFingerprints?.primaryLocationStartColumnFingerprint === column);
    if (!review || seen.has(review)) return false;
    approvedSource ??= verifySource();
    if (!approvedSource) return false;
    seen.add(review);
    return true;
  };
}

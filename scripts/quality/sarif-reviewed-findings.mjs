import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Contextual review of six CodeQL CSRF findings from run 46495140207.
// Match exact result identity and fail closed if any reviewed source changes.
const common = {
  "backend/BurgerHouse.Api/Program.cs": "0b9340f36b3a87e3957dd9d7b843e9b52fcfec7e",
  "backend/BurgerHouse.Api/Admin/AdminSecurity.cs": "497d0e55f1ce6c06da58f7bcefc272815d44c2c3",
  "backend/BurgerHouse.Api/Controllers/AdminAuthController.cs": "15ea60ef433b86be1e26a3082153500930917392",
  "backend/BurgerHouse.Api.Tests/RequestForgeryPolicyTests.cs": "54c5d6523bff78855300f95f8a4c782d1a121639",
  "backend/BurgerHouse.Api/BurgerHouse.Api.csproj": "bd9c9875f7d04a4883712089bf050f443c2b6255",
  "backend/BurgerHouse.Api/appsettings.json": "d9fbdf96b20515235ea61c467bc0a0bbab737d36"
};
const entries = [
  {
    "path": "backend/BurgerHouse.Api/Controllers/DeliveryTrackingController.cs",
    "sha": "c1c83304cdfb2d6f6173d467b6a2c271d55883fe",
    "method": "Start",
    "lineHash": "a8ee0421f4f16b0f:1",
    "column": "33",
    "reason": "Explicit bearer capability, hashed, order-bound and time-limited; no ambient cookie authority.",
    "dependencies": {
      "backend/BurgerHouse.Infrastructure/Admin/DeliveryTrackingService.cs": "da96ae1d8f20ce1bdb775c2edf6192df7514387b"
    }
  },
  {
    "path": "backend/BurgerHouse.Api/Controllers/CheckoutController.cs",
    "sha": "5c7b675c98e76f40d3318909a475cd43f5338689",
    "method": "CreateCheckoutAsync",
    "lineHash": "f615d4080f8303a2:1",
    "column": "33",
    "reason": "Explicit X-Order-Access capability, validated and bound to the requested order by the registered filter.",
    "dependencies": {
      "backend/BurgerHouse.Api/Security/PublicOrderAccess.cs": "2df8ebe3d8006f7ae76c9d8fce7a66e70681466b"
    }
  },
  {
    "path": "backend/BurgerHouse.Api/Controllers/OrdersController.cs",
    "sha": "d55065ada16372cfacb248b42c497804df71ac5b",
    "method": "Quote",
    "lineHash": "b70cc0107d55c08e:1",
    "column": "33",
    "reason": "Anonymous JSON quote; no ambient cookie authority; form-encoded requests rejected.",
    "dependencies": {
      "backend/BurgerHouse.Application/Orders/CreateOrder/CreateOrderHandler.cs": "c6e25deed52e230c26ff51fbafb3a5080a40c318",
      "backend/BurgerHouse.Application/Orders/CreateOrder/CreateOrderRequest.cs": "b17ab6937767230e370846f71420f61bb7307556",
      "backend/BurgerHouse.Infrastructure/Orders/OrderPricingService.cs": "4a93edf48bfd0c2bbf9ec9ee359a7cd7fddba108"
    }
  },
  {
    "path": "backend/BurgerHouse.Api/Controllers/OrdersController.cs",
    "sha": "d55065ada16372cfacb248b42c497804df71ac5b",
    "method": "CreateAsync",
    "lineHash": "26831113779a7636:1",
    "column": "53",
    "reason": "Anonymous JSON creation; no ambient cookie authority; form-encoded requests rejected. Abuse controls are separate from CSRF.",
    "dependencies": {
      "backend/BurgerHouse.Application/Orders/CreateOrder/CreateOrderHandler.cs": "c6e25deed52e230c26ff51fbafb3a5080a40c318",
      "backend/BurgerHouse.Application/Orders/CreateOrder/CreateOrderRequest.cs": "b17ab6937767230e370846f71420f61bb7307556",
      "backend/BurgerHouse.Infrastructure/Orders/OrderPricingService.cs": "4a93edf48bfd0c2bbf9ec9ee359a7cd7fddba108"
    }
  },
  {
    "path": "backend/BurgerHouse.Api/Controllers/PagBankWebhooksController.cs",
    "sha": "03ccd2314474971c4e67215cc048321e0d3f3827",
    "method": "Receive",
    "lineHash": "486121a5257f5563:1",
    "column": "33",
    "reason": "Server-to-server request; mandatory ECDSA/SHA-256 validation over the raw body precedes processing.",
    "dependencies": {
      "backend/BurgerHouse.Infrastructure/Payments/PagBank/PagBankWebhookSignatureValidator.cs": "022176b0bff8fda675553cb335e7a5c290bb748c"
    }
  },
  {
    "path": "backend/BurgerHouse.Api/Privacy/PrivacyModule.cs",
    "sha": "d9072a32e255d12725ec6753ab6a661c4fb6a9b2",
    "method": "Submit",
    "lineHash": "4bad5578d472719d:1",
    "column": "33",
    "reason": "Explicit X-Order-Access capability bound to the order before processing; no ambient cookie authority.",
    "dependencies": {
      "backend/BurgerHouse.Api/Security/PublicOrderAccess.cs": "2df8ebe3d8006f7ae76c9d8fce7a66e70681466b"
    }
  }
];
const root = fileURLToPath(new URL('../../', import.meta.url));
function sourceMatches(path, sha) {
  try {
    return execFileSync('git', ['hash-object', '--path=' + path, path], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() === sha;
  } catch { return false; }
}

export function createReviewMatcher({verifySource=sourceMatches}={}) {
  const seen=new Set();
  return (run,item,rule,score)=>{
    if(run.tool?.driver?.name!=='CodeQL'||rule.id!=='cs/web/missing-token-validation'||item.ruleId!==rule.id||score!==8.8||item.locations?.length!==1)return false;
    const location=item.locations[0]?.physicalLocation?.artifactLocation;
    if(location?.uriBaseId!=='%SRCROOT%')return false;
    const fp=item.partialFingerprints;
    const review=entries.find(e=>e.path===location?.uri&&e.lineHash===fp?.primaryLocationLineHash&&e.column===fp?.primaryLocationStartColumnFingerprint&&item.message?.text==="Method '"+e.method+"' handles a POST request without performing CSRF token validation.");
    if(!review||seen.has(review.method+"@"+review.path))return false;
    const sources={...common,...review.dependencies,[review.path]:review.sha};
    if(!Object.entries(sources).every(([path,sha])=>verifySource(path,sha)))return false;
    seen.add(review.method+"@"+review.path);
    return true;
  };
}

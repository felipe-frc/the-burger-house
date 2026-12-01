// Reuse the existing storefront's contracts and pure services. No provider SDK or financial rules here.
import { fetchCatalog, type CatalogProduct } from '../../../shared/storefront/features/catalog/catalog';
import { loadCheckoutSession, parseCheckoutSession, saveCheckoutSession as savePaymentContext, clearCheckoutSession as clearPaymentContext, paymentRecoveryContext } from '../../../shared/storefront/features/checkout/payment-session';
import { readBasket, persistBasket, currentBasketId, bindPendingBasket, basketHasAppliedOrder, CHECKOUT_TTL_MS, RECOVERY_KEY, RECEIPT_KEY, lineIdentity, startBasket, touchBasket, type StoredLine } from './cartStorage';
import type { CheckoutSession, CheckoutForm } from '../../../shared/storefront/features/checkout/types';
import { emptyCheckoutForm } from '../../../shared/storefront/features/checkout/types';
import type { CartItem as ApiCartItem } from '../../../shared/storefront/lib/cart-types';
import { BURGERS, SIDES_AND_DRINKS, type BurgerItem, type CartItem } from '../utils/menu';

export { fetchCatalog, loadCheckoutSession };
export { createOrder, createHostedCheckout, getPayment, isAllowedCheckoutUrl, normalizePaymentStatus } from '../../../shared/storefront/features/checkout/api';
export { emptyCheckoutForm } from '../../../shared/storefront/features/checkout/types';
export { digits, formatPhone, formatCpf, formatCep, validateDetails } from '../../../shared/storefront/features/checkout/validation';
export { lookupCep, ViaCepError } from '../../../shared/storefront/features/checkout/viacep';
export { STORE_CONFIG } from '../../../shared/storefront/config/store';
export { isStoreOpenNow, isValidHouseNumber } from '../../../scripts/utils.js';
export { ApiError } from '../../../shared/storefront/lib/api-client';
export type { CheckoutForm, CatalogProduct, ApiCartItem };
export type { OrderResponse, PaymentStatusName } from '../../../shared/storefront/features/checkout/api';

const aliases: Record<string, string> = {
  'coca-cola': 'coca-cola-original', 'coca-zero': 'coca-cola-zero', 'agua-gas': 'agua-com-gas',
};
export function catalogProduct(catalog: CatalogProduct[], id: string) {
  const product = catalog.find(item => item.storefrontId === (aliases[id] ?? id));
  return product?.code && catalog.some(item => item !== product && item.code === product.code)
    ? undefined : product;
}
export function apiItems(cart: CartItem[], catalog: CatalogProduct[]): ApiCartItem[] {
  return cart.map(item => {
    const product = catalogProduct(catalog, item.burger.id);
    return { id: item.burger.id, code: product?.code ?? '', name: product?.name ?? item.burger.name,
      price: (product?.price ?? item.burger.price) + item.extras.reduce((sum, extra) => sum + extra.price * (extra.quantity ?? 1), 0),
      extras: item.extras.map(extra => ({ code: extra.id, quantity: extra.quantity ?? 1 })), observation: item.customNotes, image: item.burger.image, imageAlt: item.burger.name,
      available: product?.available === true, quantity: item.quantity };
  });
}
export const cents = (value: number) => Math.round(value * 100);
export function subtotal(items: ApiCartItem[]) {
  return items.reduce((sum, item) => sum + cents(item.price) * item.quantity, 0) / 100;
}
export const CART_KEY = 'burger-house-drawer-cart-v1';
let visitStarted = false;
export function beginCartVisit() {
  if (visitStarted) return;
  visitStarted = true;
  migrateCheckoutStorage();
  const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  const checkout = readSession();
  if (!checkout) {
    // Unbound v1 data has no expiry or purchase identity and must not survive the migration.
    try { localStorage.removeItem(CART_KEY); } catch { /* Storage may be unavailable; existing in-memory/session fallbacks remain authoritative. */ }
  }
  // Reload and history traversal belong to the active visit. A new document navigation is independent,
  // even when a browser restores sessionStorage after being closed. A pending checkout is an exception.
  if (navigation?.type === 'navigate' && currentBasketId() && !checkout) startBasket();
}
export const SUBMISSION_KEY = 'burger-house-drawer-submission-v1';
const DRAFT_PREFIX = 'burger-house-checkout-draft-v2:';
type DraftStep = 'bag' | 'details' | 'review';
let draftMemory: { id: string; form: CheckoutForm; step: DraftStep; updatedAt: number } | undefined;
function draftMetadata(value: { updatedAt?: number; step?: DraftStep; fulfillment?: string; form?: { fulfillment?: string } } | null) {
  const fulfillment = value?.fulfillment ?? value?.form?.fulfillment;
  if (!value || !Number.isFinite(value.updatedAt) || Date.now() - value.updatedAt! > 30 * 60000 || value.updatedAt! > Date.now() ||
      !['bag','details','review'].includes(value.step ?? '') || !['delivery','pickup'].includes(fulfillment ?? '')) return null;
  return { fulfillment: fulfillment as 'delivery' | 'pickup', step: value.step!, updatedAt: value.updatedAt! };
}
export function readCheckoutDraft(): { form: CheckoutForm; step: DraftStep } | null {
  try {
    const id = currentBasketId();
    if (!id) return null;
    // A draft containing personal details belongs to this document only.
    if (draftMemory?.id === id && Date.now() >= draftMemory.updatedAt && Date.now() - draftMemory.updatedAt <= 30 * 60000) {
      return { form: { ...draftMemory.form }, step: draftMemory.step };
    }
    const value = draftMetadata(JSON.parse(sessionStorage.getItem(DRAFT_PREFIX + id) ?? 'null'));
    if (!value) return null;
    const step = value.step === 'bag' ? 'bag' : 'details';
    return { form: { ...emptyCheckoutForm, fulfillment: value.fulfillment }, step };
  } catch { return null; }
}
export function saveCheckoutDraft(form: CheckoutForm, step: DraftStep) {
  try {
    touchBasket();
    const id = readBasket().id;
    const updatedAt = Date.now();
    draftMemory = { id, form: { ...form }, step, updatedAt };
    sessionStorage.setItem(DRAFT_PREFIX + id, JSON.stringify({ fulfillment: form.fulfillment, step, updatedAt }));
  } catch { /* The in-memory form remains usable. */ }
}
export function clearCheckoutDraft() {
  draftMemory = undefined;
  try { const id = currentBasketId(); if (id) sessionStorage.removeItem(DRAFT_PREFIX + id); } catch { /* Storage may be unavailable. */ }
}
function menuProduct(id: string): BurgerItem | undefined {
  const burger = BURGERS.find(item => item.id === id);
  if (burger) return burger;
  const item = SIDES_AND_DRINKS.find(item => item.id === id);
  if (item) return { ...item, tagline: item.desc, badge: '', badgeType: 'classic', description: item.desc,
    ingredients: item.desc, prices: { small: item.price, medium: item.price, large: item.price } };
  if (typeof id === 'string' && /^catalog:[a-z0-9_-]{1,100}$/i.test(id)) return {
    id, name: 'Produto do cardápio', tagline: '', badge: '', badgeType: 'classic', description: '',
    ingredients: '', image: '', price: 0, prices: { small: 0, medium: 0, large: 0 },
  };
}
export function readDrawerCart(): CartItem[] {
  try {
    const context = readSession();
    const basket = readBasket(context?.basketId);
    // Adopt legacy data only when an acknowledged checkout still identifies the active purchase.
    const legacy = context && !context.basketId ? JSON.parse(localStorage.getItem(CART_KEY) ?? '[]') : null;
    const saved: unknown = legacy ?? basket.items;
    if (!Array.isArray(saved)) return [];
    const seen = new Set<string>();
    const cart = saved.flatMap(item => {
      const burger = item && menuProduct(item.id);
      if (!burger || seen.has(burger.id) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99) return [];
      seen.add(burger.id);
      return [{ burger, quantity: item.quantity, size: 'medium' as const, extras: Array.isArray(item.extras) ? item.extras.filter((extra: { id: string; name: string; price: number; quantity: number }) => typeof extra.id === 'string' && typeof extra.name === 'string' && Number.isFinite(extra.price) && extra.price > 0 && Number.isInteger(extra.quantity ?? 1) && (extra.quantity ?? 1) >= 1 && (extra.quantity ?? 1) <= 3) : [], customNotes: typeof item.customNotes === 'string' ? item.customNotes.slice(0, 280) : '' }];
    });
    if (legacy) {
      persistDrawerCart(cart);
      const snapshot = serializeCart(cart).map(line => ({ ...line, quantity:
        context!.lines?.find(paid => paid.id === line.id)?.quantity ??
        context!.items.find(paid => paid.name === cart.find(item => item.burger.id === line.id)?.burger.name)?.quantity ?? 0
      })).filter(line => line.quantity > 0);
      saveCheckoutSession({ ...context!, basketId: basket.id, cartSnapshot: snapshot });
      localStorage.removeItem(CART_KEY);
    }
    return cart;
  } catch { return []; }
}
export function persistDrawerCart(cart: CartItem[]) {
  try { persistBasket(serializeCart(cart)); }
  catch { /* The in-memory cart remains usable; payment storage is checked separately. */ }
}
export const serializeCart = (cart: CartItem[]): StoredLine[] => cart.map(item => ({ id: item.burger.id, quantity: item.quantity, extras: item.extras, customNotes: item.customNotes }));
export function mergeCartMutation(base: CartItem[], desired: CartItem[], latest: CartItem[]): CartItem[] {
  const identity = (item: CartItem) => lineIdentity(serializeCart([item])[0]);
  const before = new Map(base.map(item => [identity(item), item]));
  const after = new Map(desired.map(item => [identity(item), item]));
  const result = new Map(latest.map(item => [identity(item), item]));
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const delta = (after.get(key)?.quantity ?? 0) - (before.get(key)?.quantity ?? 0);
    if (!delta) continue;
    const quantity = Math.min(99, Math.max(0, (result.get(key)?.quantity ?? 0) + delta));
    if (!quantity) result.delete(key);
    else result.set(key, { ...(result.get(key) ?? after.get(key)!), quantity });
  }
  return [...new Set([...desired.map(identity), ...latest.map(identity)])].flatMap(key => result.has(key) ? [result.get(key)!] : []);
}
export type ReceiptLine = { id: string; code: string; name: string; quantity: number; price: number };
export type DrawerSession = CheckoutSession & {
  basketId?: string;
  cartSnapshot?: StoredLine[];
  signature?: string;
  lines?: ReceiptLine[];
  address?: string;
  observation?: string;
};
function drawerSession(raw: string | null): DrawerSession | null {
  const session = parseCheckoutSession(raw) as DrawerSession | null;
  if (!session) return null;
  if (session.cartApplied) return null;
  const createdAt = Date.parse(session.createdAt);
  if (!Number.isFinite(createdAt) || createdAt > Date.now() || Date.now() - createdAt > CHECKOUT_TTL_MS) return null;
  if (session.lines && (!Array.isArray(session.lines) || session.lines.some(line =>
    !line || typeof line.id !== 'string' || typeof line.code !== 'string' || typeof line.name !== 'string' ||
    !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99 || !Number.isFinite(line.price) || line.price < 0))) return null;
  if ((session.address !== undefined && typeof session.address !== 'string') ||
      (session.observation !== undefined && typeof session.observation !== 'string')) return null;
  if (session.basketId !== undefined && !/^[a-f0-9-]{36}$/.test(session.basketId)) return null;
  if (session.cartSnapshot !== undefined && (!Array.isArray(session.cartSnapshot) || session.cartSnapshot.some(line =>
    !line || typeof line.id !== 'string' || !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99 ||
    line.extras !== undefined && (!Array.isArray(line.extras) || line.extras.some(extra => !extra || typeof extra.id !== 'string'))))) return null;
  // Settlement is shared across tabs. A stale tab session cannot reopen a completed purchase.
  if (session.basketId && basketHasAppliedOrder(session.basketId, session.orderId)) return null;
  return session;
}
export function readSession(): DrawerSession | null {
  try {
    const saved = drawerSession(sessionStorage.getItem('burger-house-payment-v1'));
    if (saved) return saved;
    const recovered = drawerSession(localStorage.getItem(RECOVERY_KEY));
    return recovered && (!currentBasketId() || currentBasketId() === recovered.basketId) ? recovered : null;
  } catch { return null; }
}

// Explicit startup housekeeping, before React renders. Readers only project validated data.
export function migrateCheckoutStorage() {
  try { localStorage.removeItem(RECEIPT_KEY); } catch { /* Legacy receipts are not used. */ }
  for (const [name, key] of [['sessionStorage', 'burger-house-payment-v1'], ['localStorage', RECOVERY_KEY]] as const) {
    try {
      const storage = window[name];
      const raw = storage.getItem(key);
      if (raw === null) continue;
      const safe = drawerSession(raw);
      if (!safe) storage.removeItem(key);
      else {
        const next = JSON.stringify(paymentRecoveryContext(safe));
        if (next !== raw && storage.getItem(key) === raw) storage.setItem(key, next);
      }
    } catch { /* Unavailable storage cannot block the in-memory checkout. */ }
  }
  try {
    const keys = Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.key(i))
      .filter((key): key is string => !!key?.startsWith(DRAFT_PREFIX));
    for (const key of keys) {
      try {
        const raw = sessionStorage.getItem(key);
        const safe = draftMetadata(JSON.parse(raw ?? 'null'));
        if (!safe) sessionStorage.removeItem(key);
        else if (JSON.stringify(safe) !== raw) sessionStorage.setItem(key, JSON.stringify(safe));
      } catch { sessionStorage.removeItem(key); }
    }
  } catch { /* Storage may be disabled. */ }
}
export function clearPendingRecovery(orderId?: number) {
  try {
    const recovered = JSON.parse(localStorage.getItem(RECOVERY_KEY) ?? 'null');
    if (recovered && (orderId === undefined || recovered.orderId === orderId)) localStorage.removeItem(RECOVERY_KEY);
  } catch { /* Storage may be unavailable; existing in-memory/session fallbacks remain authoritative. */ }
}
export function saveCheckoutSession(session: DrawerSession) {
  if (session.cartApplied) {
    clearCheckoutSession(session.orderId);
    return;
  }
  savePaymentContext(session);
  if (session.basketId) bindPendingBasket(session.basketId, session.createdAt);
  try { localStorage.setItem(RECOVERY_KEY, JSON.stringify(paymentRecoveryContext(session))); }
  catch { /* sessionStorage still retains the acknowledged order. */ }
}
export function clearCheckoutSession(orderId?: number) {
  const context = loadCheckoutSession();
  clearPaymentContext();
  clearPendingRecovery(orderId ?? context?.orderId);
}
export function archivePaidReceipt(session: DrawerSession) {
  try { localStorage.removeItem(RECEIPT_KEY); } catch { /* Storage may be unavailable; existing in-memory/session fallbacks remain authoritative. */ }
  try {
    if (typeof session.orderAccessToken === 'string' && session.orderAccessToken) {
      // Restrict the authorized receipt proof to the active tab session and minimal lookup credentials.
      sessionStorage.setItem(RECEIPT_KEY, JSON.stringify({
        version: 2,
        orderId: session.orderId,
        orderAccessToken: session.orderAccessToken,
      }));
    }
    clearPendingRecovery(session.orderId);
  } catch { /* Storage may be unavailable; existing in-memory/session fallbacks remain authoritative. */ }
}
export function clearArchivedReceipt() {
  try { sessionStorage.removeItem(RECEIPT_KEY); } catch { /* Storage may be unavailable; existing in-memory/session fallbacks remain authoritative. */ }
  try { localStorage.removeItem(RECEIPT_KEY); } catch { /* Storage may be unavailable; existing in-memory/session fallbacks remain authoritative. */ }
}
const RETURN_PARAMETERS = ['status', 'payment_id', 'order_id', 'checkout_id', 'reference_id'] as const;
export function hasReturnParameters() {
  const query = new URLSearchParams(location.search);
  return RETURN_PARAMETERS.some(key => query.has(key));
}
export function stripReturnParameters() {
  try {
    const url = new URL(location.href);
    let changed = false;
    for (const key of RETURN_PARAMETERS) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }
    if (changed) history.replaceState(history.state, '', url);
  } catch { /* History replacement may be unavailable outside a browser document. */ }
}
export async function signature(form: CheckoutForm, items: ApiCartItem[]) {
  const value = JSON.stringify({ form, items: items.map(({ code, quantity, price, extras, observation }) => ({ code, quantity, price, extras, observation })) });
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}
export function addressText(form: CheckoutForm, pickupAddress: string) {
  return form.fulfillment === 'pickup' ? pickupAddress :
    `${form.street.trim()}, ${form.houseNumber.trim()} — ${form.neighborhood.trim()}, ${form.city.trim()} · ${form.zipCode}${form.complement.trim() ? ` · ${form.complement.trim()}` : ''}`;
}

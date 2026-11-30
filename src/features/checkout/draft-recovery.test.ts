import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { emptyCheckoutForm } from '../../../shared/storefront/features/checkout/types';

let model: typeof import('../../../frontend/src/checkout/model');
let baskets: typeof import('../../../frontend/src/checkout/cartStorage');
beforeEach(async () => {
  vi.resetModules();
  localStorage.clear(); sessionStorage.clear();
  vi.stubGlobal('performance', { getEntriesByType: () => [{ type: 'reload' }] });
  model = await import('../../../frontend/src/checkout/model');
  baskets = await import('../../../frontend/src/checkout/cartStorage');
  baskets.startBasket();
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const draftKey = () => 'burger-house-checkout-draft-v2:' + baskets.currentBasketId();
const pending = () => ({ version: 1 as const, orderId: 99, paymentId: 0,
  orderAccessToken: 'synthetic-order-proof', fulfillment: 'pickup' as const,
  subtotal: 10, deliveryFee: 0, total: 10, createdAt: new Date().toISOString(),
  items: [{ code: 'synthetic', name: 'Synthetic item', quantity: 1 }], basketId: baskets.currentBasketId(),
});

it('reads draft metadata repeatedly without consuming it or changing browser storage', () => {
  const stored = JSON.stringify({ fulfillment: 'delivery', step: 'review', updatedAt: Date.now() });
  sessionStorage.setItem(draftKey(), stored);
  const first = model.readCheckoutDraft();
  expect(first).toEqual({ form: { ...emptyCheckoutForm, fulfillment: 'delivery' }, step: 'details' });
  expect(model.readCheckoutDraft()).toEqual(first);
  expect(sessionStorage.getItem(draftKey())).toBe(stored);
});

it('does not recreate a recovery record cleared by another tab during a read', () => {
  model.saveCheckoutSession(pending());
  sessionStorage.removeItem('burger-house-payment-v1');
  const get = Storage.prototype.getItem;
  let interleaved = false;
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(function (this: Storage, key: string) {
    const value = get.call(this, key);
    if (this === localStorage && key === baskets.RECOVERY_KEY && !interleaved) {
      interleaved = true;
      localStorage.removeItem(key); // The other tab has just confirmed and cleared the order.
    }
    return value;
  });
  model.readSession();
  expect(interleaved).toBe(true);
  expect(localStorage.getItem(baskets.RECOVERY_KEY)).toBeNull();
  expect(sessionStorage.getItem('burger-house-payment-v1')).toBeNull();
  expect(model.readSession()).toBeNull();
});

it('migrates legacy personal data once before rendering, preserving draft and payment recovery', () => {
  const personal = { ...emptyCheckoutForm, fulfillment: 'delivery' as const,
    customerName: 'Synthetic Customer', zipCode: '00000-000', street: 'Synthetic Street', observation: 'Private note' };
  sessionStorage.setItem(draftKey(), JSON.stringify({ form: personal, step: 'review', updatedAt: Date.now() }));
  const legacy = { ...pending(), address: 'Synthetic Street, 10', observation: 'Private note', customerName: 'Synthetic Customer' };
  for (const [store, key] of [[sessionStorage, 'burger-house-payment-v1'], [localStorage, baskets.RECOVERY_KEY]] as const) {
    store.setItem(key, JSON.stringify(legacy));
  }
  model.migrateCheckoutStorage();
  const after = [sessionStorage.getItem(draftKey()), sessionStorage.getItem('burger-house-payment-v1'), localStorage.getItem(baskets.RECOVERY_KEY)];
  expect(after.join('')).not.toMatch(/Synthetic Customer|Synthetic Street|00000-000|Private note/);
  expect(model.readCheckoutDraft()?.form.fulfillment).toBe('delivery');
  expect(model.readCheckoutDraft()?.step).toBe('details');
  expect(model.readSession()?.orderId).toBe(99);
  const writes = vi.spyOn(Storage.prototype, 'setItem');
  model.migrateCheckoutStorage();
  expect(writes).not.toHaveBeenCalled();
  expect([sessionStorage.getItem(draftKey()), sessionStorage.getItem('burger-house-payment-v1'), localStorage.getItem(baskets.RECOVERY_KEY)]).toEqual(after);
});

it('keeps the active form in memory and saves only metadata, with isolated baskets and expiry', () => {
  model.saveCheckoutDraft({ ...emptyCheckoutForm, customerName: 'Synthetic Customer' }, 'review');
  expect(model.readCheckoutDraft()?.form.customerName).toBe('Synthetic Customer');
  expect(sessionStorage.getItem(draftKey())).not.toContain('Synthetic Customer');
  const id = baskets.currentBasketId();
  baskets.startBasket();
  expect(model.readCheckoutDraft()).toBeNull();
  sessionStorage.setItem(baskets.CART_POINTER, id!);
  vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 31 * 60000);
  expect(model.readCheckoutDraft()).toBeNull();
  model.migrateCheckoutStorage();
  expect(sessionStorage.getItem(draftKey())).toBeNull();
});

it('does not restore a pending tab or global recovery record after shared basket settlement', async () => {
  const session = pending();
  model.saveCheckoutSession(session);
  await baskets.settleBasket(session.basketId!, session.orderId, []);
  const key = baskets.CART_PREFIX + session.basketId;
  localStorage.setItem(key, JSON.stringify({ ...JSON.parse(localStorage.getItem(key)!), updatedAt: Date.now() - 31 * 60000 }));
  const writes = vi.spyOn(Storage.prototype, 'setItem');
  expect(model.readSession()).toBeNull();
  expect(writes).not.toHaveBeenCalled();
  model.migrateCheckoutStorage();
  expect(sessionStorage.getItem('burger-house-payment-v1')).toBeNull();
  expect(localStorage.getItem(baskets.RECOVERY_KEY)).toBeNull();
});

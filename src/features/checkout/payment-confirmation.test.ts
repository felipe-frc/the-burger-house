import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useCheckout } from '../../../frontend/src/checkout/useCheckout';
import { saveCheckoutSession } from '../../../frontend/src/checkout/model';
import { startBasket } from '../../../frontend/src/checkout/cartStorage';
import * as api from '../../../shared/storefront/features/checkout/api';
import type { StorefrontCatalog } from '../../../frontend/src/utils/useStorefrontCatalog';

vi.mock('../../../frontend/src/privacy/publicContact', () => ({ publicWhatsAppNumber: () => '5511999990000' }));
const approved: api.PaymentResponse = { orderId: 99, paymentId: 17, amount: 10, status: 'Approved', method: 'Pix', createdAt: '2026-11-30T00:00:00Z' };
const storefrontCatalog: StorefrontCatalog = { catalog: [], catalogState: 'ready',
  refreshCatalog: async () => [], publishCatalog: () => {} };
beforeEach(() => {
  localStorage.clear(); sessionStorage.clear();
  const basketId = startBasket();
  saveCheckoutSession({ version: 1, basketId, orderId: 99, paymentId: 17, orderAccessToken: 'synthetic-order-proof',
    fulfillment: 'pickup', subtotal: 10, total: 10, deliveryFee: 0, createdAt: new Date().toISOString(),
    items: [{ code: 'synthetic', name: 'Synthetic item', quantity: 1 }],
    lines: [{ id: 'synthetic', code: 'synthetic', name: 'Synthetic item', quantity: 1, price: 10 }], cartSnapshot: [],
  });
  vi.spyOn(api, 'getPayment').mockResolvedValue(approved);
  vi.stubGlobal('fetch', vi.fn(async () => new Response('[]', { headers: { 'Content-Type': 'application/json' } })));
  vi.spyOn(window, 'open').mockReturnValue(window);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
async function confirmedCheckout() {
  const hook = renderHook(() => useCheckout({ isOpen: true, cart: [], onUpdateCart: () => {}, onOpen: () => {}, initialMode: 'takeaway', storefrontCatalog }));
  await waitFor(() => { expect(hook.result.current.session?.cartApplied).toBe(true); expect(hook.result.current.checking).toBe(false); });
  return hook;
}

it('shares an authorized paid summary after a fresh backend confirmation, without reviving recovery storage', async () => {
  const hook = await confirmedCheckout();
  const completed = hook.result.current.session;
  await act(() => hook.result.current.whatsapp(false));
  expect(api.getPayment).toHaveBeenCalledTimes(2);
  expect(window.open).toHaveBeenCalledTimes(1);
  expect(decodeURIComponent(vi.mocked(window.open).mock.calls[0][0]!.toString())).toContain('Pedido pago #99');
  expect(hook.result.current.session).toBe(completed);
  expect(localStorage.getItem('burger-house-pending-checkout-v2')).toBeNull();
  expect(sessionStorage.getItem('burger-house-payment-v1')).toBeNull();
});

it.each([{ ...approved, orderId: 100 }, { ...approved, amount: 9 }, { ...approved, status: 'Pending' as const }])('refuses sharing for an unconfirmed order, amount or status: %j', async payment => {
  const hook = await confirmedCheckout();
  vi.mocked(api.getPayment).mockResolvedValue(payment);
  await act(() => hook.result.current.whatsapp(false));
  expect(window.open).not.toHaveBeenCalled();
});

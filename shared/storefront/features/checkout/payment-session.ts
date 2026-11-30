import type { CheckoutSession } from "./types";
import { isAllowedCheckoutUrl } from "./api";

const KEY = "burger-house-payment-v1";

// Explicit recovery projection: never serialize a caller-owned checkout form, address or order notes.
type RecoveryContext = CheckoutSession & {
  basketId?: string;
  cartSnapshot?: { id: string; quantity: number; extras?: { id: string; name: string; price: number; quantity?: number }[]; customNotes?: string }[];
  signature?: string;
  lines?: { id: string; code: string; name: string; quantity: number; price: number }[];
};
export function paymentRecoveryContext(session: RecoveryContext): RecoveryContext {
  return {
    version: session.version, orderId: session.orderId, orderAccessToken: session.orderAccessToken,
    paymentId: session.paymentId, checkoutUrl: session.checkoutUrl, cartApplied: session.cartApplied,
    fulfillment: session.fulfillment, discount: session.discount, subtotal: session.subtotal,
    deliveryFee: session.deliveryFee, total: session.total, createdAt: session.createdAt,
    items: session.items.map(({ code, name, quantity }) => ({ code, name, quantity })),
    basketId: session.basketId, signature: session.signature,
    // Keep the existing basket variant identity for exactly-once cart settlement.
    cartSnapshot: Array.isArray(session.cartSnapshot) ? session.cartSnapshot.map(({ id, quantity, extras, customNotes }) => ({
      id, quantity, customNotes, extras: Array.isArray(extras) ? extras.map(({ id, name, price, quantity }) => ({ id, name, price, quantity })) : undefined,
    })) : undefined,
    lines: Array.isArray(session.lines) ? session.lines.map(({ id, code, name, quantity, price }) => ({ id, code, name, quantity, price })) : undefined,
  };
}

export function saveCheckoutSession(session: RecoveryContext) {
  try {
    window.sessionStorage.setItem(KEY, JSON.stringify(paymentRecoveryContext(session)));
  } catch {
    throw new Error(
      "Não foi possível salvar o retorno do pagamento. Habilite o armazenamento do navegador e tente novamente.",
    );
  }
}

export function loadCheckoutSession(): CheckoutSession | null {
  try {
    const value = JSON.parse(
      window.sessionStorage.getItem(KEY) ?? "null",
    ) as CheckoutSession | null;
    if (
      !value ||
      (value.orderAccessToken !== undefined && (typeof value.orderAccessToken !== "string" || value.orderAccessToken.length > 2048)) ||
      value.version !== 1 ||
      !Number.isInteger(value.orderId) ||
      value.orderId <= 0 ||
      !Number.isInteger(value.paymentId) ||
      value.paymentId < 0 ||
      (value.paymentId === 0 && value.checkoutUrl !== undefined) ||
      !["delivery", "pickup"].includes(value.fulfillment) ||
      ![value.total, value.subtotal, value.deliveryFee].every(
        (n) => typeof n === "number" && Number.isFinite(n) && n >= 0,
      ) ||
      !Array.isArray(value.items) ||
      !value.items.length ||
      value.items.some(
        (item) =>
          !item ||
          typeof item.code !== "string" ||
          typeof item.name !== "string" ||
          !Number.isInteger(item.quantity) ||
          item.quantity < 1 ||
          item.quantity > 99,
      ) ||
      (value.checkoutUrl !== undefined && !isAllowedCheckoutUrl(value.checkoutUrl))
    ) {
      return null;
    }
    const safe = paymentRecoveryContext(value);
    // Migrate existing records in place, stripping old address and personal fields.
    const serialized = JSON.stringify(safe);
    try { if (window.sessionStorage.getItem(KEY) !== serialized) window.sessionStorage.setItem(KEY, serialized); } catch { /* Storage may be unavailable. */ }
    return safe;
  } catch {
    return null;
  }
}

export function clearCheckoutSession() {
  try {
    window.sessionStorage.removeItem(KEY);
  } catch {
    /* Storage may be disabled. */
  }
}

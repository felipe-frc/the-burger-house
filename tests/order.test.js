// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  createOrder: vi.fn(),
  createCheckout: vi.fn(),
  getPaymentStatus: vi.fn(),
}));
vi.mock("../scripts/api.js", async (importOriginal) => ({
  ...(await importOriginal()),
  ...mocks,
}));
function setupOrderDom() {
  document.body.innerHTML = `
    <div id="cart-modal" class="hidden"></div>
    <div id="address-modal" class="hidden"></div>
    <div id="review-modal" class="hidden"></div>
    <div id="payment-modal" class="hidden"></div>

    <button id="cart-btn"></button>
    <button id="close-modal-btn"></button>
    <button id="go-to-address-btn"></button>
    <button id="back-to-cart-btn"></button>
    <button id="go-to-review-btn"></button>
    <button id="back-to-address-btn"></button>

    <button id="go-to-payment-btn">
      <span>Ir para pagamento</span>
    </button>

    <button id="back-to-review-btn">
      <span>Voltar</span>
    </button>

    <div id="cart-items"></div>
    <div id="cart-total"></div>
    <div id="cart-count"></div>
    <div id="cart-item-count-label"></div>

    <div id="review-items"></div>
    <div id="review-address"></div>
    <div id="review-total"></div>

    <div id="delivery-fields"></div>

    <div
      id="pickup-info"
      class="hidden"
    ></div>

    <p
      id="address-warn"
      class="hidden"
    ></p>

    <span
      id="cep-loading"
      class="hidden"
    ></span>

    <input id="customer-name" value="Cliente Teste" /><input id="customer-phone" value="11999990000" /><input id="customer-email" value="cliente@teste.com" /><input id="customer-tax-id" value="52998224725" /><input id="cep" />
    <input id="street" />
    <input id="neighborhood" />
    <input id="city" />
    <input id="house-number" />
    <input id="complement" />

    <textarea id="order-notes"></textarea>



    <div id="payment-total"></div>

    <p
      id="payment-error"
      class="hidden"
    ></p>

    <progress
      id="payment-progress"
      class="hidden"
      value="0"
      max="100"
    ></progress>

    <input
      type="radio"
      id="order-type-delivery"
      name="order-type"
      value="delivery"
      checked
    />

    <input
      type="radio"
      id="order-type-pickup"
      name="order-type"
      value="pickup"
    />
  `;
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.stubEnv("VITE_FORCE_STORE_OPEN", "false");
  vi.setSystemTime(new Date("2026-01-01T20:00:00-03:00"));
  localStorage.clear();
  sessionStorage.clear();
  setupOrderDom();
  document.body.insertAdjacentHTML(
    "beforeend",
    '<p id="checkout-status"></p><button id="check-payment-btn"></button><button id="confirm-whatsapp-btn"></button>',
  );
  vi.stubGlobal(
    "Toastify",
    vi.fn(() => ({ showToast: vi.fn() })),
  );
  window.open = vi.fn(() => ({}));
  mocks.createOrder.mockResolvedValue({ orderId: 99, subtotal: 43.9, deliveryFee: 0, total: 43.9 });
  mocks.createCheckout.mockResolvedValue({
    paymentId: 17,
    checkoutUrl: "https://pagamento.pagbank.com.br/checkout/CHEC_test",
  });
  mocks.getPaymentStatus.mockResolvedValue({ paymentId: 17, orderId: 99, amount: 43.9, status: 2 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
async function setup(type = "pickup") {
  const state = await import("../scripts/state.js");
  state.setCart([{ id: "burger-praiano", name: "O Praiano", price: 43.9, quantity: 1 }]);
  state.setOrderType(type);
  const order = await import("../scripts/order.js");
  return { state, order };
}
it.each([
  ["3", "3"],
  ["34", "34"],
  ["349", "(34) 9"],
  ["3499999", "(34) 99999"],
  ["34999999999", "(34) 99999-9999"],
  ["abc(34) 99999-9999!", "(34) 99999-9999"],
  ["349999999991234", "(34) 99999-9999"],
])("masks mobile input %s progressively", async (value, expected) => {
  const { order } = await setup();
  order.bindOrderEvents();
  const phone = document.getElementById("customer-phone");
  phone.value = value;
  phone.dispatchEvent(new Event("input"));
  expect(phone.value).toBe(expected);
});

it("provides clear mobile validation translations", async () => {
  const { translate } = await import("../scripts/i18n.js");
  expect(translate("address.invalidPhone", "pt-BR")).toBe("Informe um celular válido com DDD.");
  expect(translate("address.invalidPhone", "en-US")).toBe(
    "Enter a valid mobile phone number with area code.",
  );
});
it("reviews a pickup order, confirms through backend and sends the preserved message once", async () => {
  const { state, order } = await setup();
  document.body.insertAdjacentHTML("beforeend", '<button id="new-order-btn"></button>');
  order.bindOrderEvents();
  document.getElementById("order-notes").value = "Sem cebola.";
  for (const id of [
    "cart-btn",
    "go-to-address-btn",
    "back-to-cart-btn",
    "go-to-review-btn",
    "back-to-address-btn",
    "go-to-review-btn",
    "back-to-review-btn",
  ])
    document.getElementById(id).click();
  expect(document.getElementById("review-items").textContent).toContain("O Praiano");
  expect(document.getElementById("review-total").textContent.replaceAll("\u00a0", " ")).toContain(
    "43,90",
  );
  await order.openPaymentStep();
  expect(window.open).not.toHaveBeenCalled();
  document.getElementById("confirm-whatsapp-btn").click();
  await vi.advanceTimersByTimeAsync(20);
  const message = new URL(window.open.mock.calls[0][0]).searchParams.get("text");
  expect(message).toContain("O Praiano");
  expect(message).toContain("Sem cebola.");
  expect(state.getCart()).toHaveLength(1);
  expect(document.getElementById("order-notes").value).toBe("Sem cebola.");
  document.getElementById("confirm-whatsapp-btn").click();
  await vi.advanceTimersByTimeAsync(20);
  expect(window.open).toHaveBeenCalledTimes(1);
  document.getElementById("new-order-btn").click();
  expect(state.getCart()).toEqual([]);
  expect(document.getElementById("order-notes").value).toBe("");
  expect(document.getElementById("customer-email").value).toBe("");
  expect(document.getElementById("customer-tax-id").value).toBe("");
  document.getElementById("confirm-whatsapp-btn").click();
  await vi.advanceTimersByTimeAsync(20);
  expect(window.open).toHaveBeenCalledTimes(1);
});

it("restores a cached return from storage and never revives a cleared order", async () => {
  const { state, order } = await setup();
  document.body.insertAdjacentHTML("beforeend", '<button id="new-order-btn"></button>');
  order.bindOrderEvents();
  await order.openPaymentStep();
  await order.resumeCheckoutReturn();
  expect(document.getElementById("payment-modal").classList.contains("hidden")).toBe(false);
  sessionStorage.removeItem("burger-house-checkout");
  await order.resumeCheckoutReturn();
  expect(state.getCart()).toEqual([]);
  expect(document.getElementById("customer-name").value).toBe("");
  expect(document.getElementById("customer-name").defaultValue).toBe("");
  expect(document.getElementById("payment-modal").classList.contains("hidden")).toBe(true);
});

it.each(["pickup", "delivery"])(
  "preserves Unicode through stored %s order and WhatsApp URL",
  async (type) => {
    let { order } = await setup(type);
    const notes = "Observações: pão, açúcar, ação, ç, 🍔, 🥤, € + & # %";
    document.getElementById("order-notes").value = notes;
    if (type === "delivery") {
      const fields = {
        cep: "38400-000",
        street: "Rua São João",
        neighborhood: "São José",
        city: "Uberlândia",
        "house-number": "123",
      };
      for (const [id, value] of Object.entries(fields)) document.getElementById(id).value = value;
    }
    await order.openPaymentStep();
    const original = JSON.parse(sessionStorage.getItem("burger-house-checkout")).message;
    expect(original.startsWith("🍔 *Novo Pedido - The Burger House*\n\n")).toBe(true);
    for (const text of [
      "Itens do pedido",
      "Resumo",
      "Observações",
      notes,
      type === "pickup" ? "Retirada no local" : "Endereço de entrega",
    ]) {
      expect(original).toContain(text);
    }
    expect(original).not.toContain("\uFFFD");

    // Simulate returning from payment: read the message from sessionStorage again.
    vi.resetModules();
    order = (await setup(type)).order;
    order.bindOrderEvents();
    await vi.advanceTimersByTimeAsync(20);
    document.getElementById("confirm-whatsapp-btn").click();
    await vi.advanceTimersByTimeAsync(20);
    expect(window.open).toHaveBeenCalledOnce();
    const [openedUrl, target] = window.open.mock.calls[0];
    const url = new URL(openedUrl);
    expect(target).toBe("_blank");
    expect(url.origin + url.pathname).toBe("https://api.whatsapp.com/send/");
    expect(url.searchParams.get("phone")).toMatch(/^\d+$/);
    expect(openedUrl.split("&text=")[1]).toBe(encodeURIComponent(original));
    expect(openedUrl).toContain("%F0%9F%8D%94");
    expect(openedUrl).not.toContain("%EF%BF%BD");
    expect(url.searchParams.get("text")).toBe(original);
    expect(decodeURIComponent(openedUrl.split("&text=")[1])).toBe(original);
  },
);

it("restores delivery fields and notes when returning in the same tab", async () => {
  mocks.getPaymentStatus.mockResolvedValue({ paymentId: 17, orderId: 99, amount: 43.9, status: 1 });
  let { order } = await setup("delivery");
  const fields = {
    "customer-name": "Cliente Teste",
    "customer-phone": "11999990000",
    "customer-email": "cliente@teste.com",
    "customer-tax-id": "52998224725",
    cep: "38400-000",
    street: "Rua dos Testes",
    neighborhood: "Centro",
    city: "Uberlandia",
    "house-number": "123",
    complement: "Apto 1",
    "order-notes": "Sem cebola",
  };
  for (const [id, value] of Object.entries(fields)) document.getElementById(id).value = value;
  await order.openPaymentStep();
  for (const id of Object.keys(fields)) document.getElementById(id).value = "";
  vi.resetModules();
  order = (await setup("delivery")).order;
  order.bindOrderEvents();
  await vi.advanceTimersByTimeAsync(20);
  for (const [id, value] of Object.entries(fields))
    expect(document.getElementById(id).value).toBe(value);
  document.getElementById("go-to-review-btn").click();
  expect(document.getElementById("review-address").textContent).toContain("123");
});
it("new order clears all personal fields and checkout state but preserves language and configuration", async () => {
  document.body.insertAdjacentHTML(
    "beforeend",
    '<button id="new-order-btn" class="hidden"></button>',
  );
  const { state, order } = await setup();
  order.bindOrderEvents();
  const fields = [
    "customer-name",
    "customer-phone",
    "customer-email",
    "customer-tax-id",
    "cep",
    "street",
    "house-number",
    "neighborhood",
    "city",
    "complement",
    "order-notes",
  ];
  document.getElementById("order-notes").value = "Private notes";
  await order.openPaymentStep();
  await order.checkCheckoutReturn();
  expect(document.getElementById("new-order-btn").classList.contains("hidden")).toBe(false);
  document.getElementById("back-to-review-btn").click();
  expect(document.getElementById("review-modal").classList.contains("hidden")).toBe(true);
  for (const id of fields) document.getElementById(id).value = "Private data";
  state.setCart([
    { id: "burger-praiano", quantity: 1, price: 43.9, observation: "Private item notes" },
  ]);
  document.body.insertAdjacentHTML(
    "beforeend",
    '<select id="language-select"><option value="pt-BR">PT</option><option value="en-US">EN</option></select>',
  );
  const { bindLanguageSwitcher, getCurrentLanguage } = await import("../scripts/i18n.js");
  bindLanguageSwitcher();
  document.getElementById("language-select").value = "en-US";
  document.getElementById("language-select").dispatchEvent(new Event("change"));
  localStorage.setItem("public-config", "keep");
  localStorage.setItem("burger-house-checkout", "legacy private context");
  document.getElementById("new-order-btn").click();
  expect(state.getCart()).toEqual([]);
  for (const id of fields) expect(document.getElementById(id).value).toBe("");
  for (const storage of [localStorage, sessionStorage]) {
    for (const key of ["cart", "orderType", "burger-house-checkout"])
      expect(storage.getItem(key)).toBeNull();
  }
  expect(getCurrentLanguage()).toBe("en-US");
  expect(localStorage.getItem("public-config")).toBe("keep");
  expect(document.getElementById("payment-modal").classList.contains("hidden")).toBe(true);
  mocks.getPaymentStatus.mockClear();
  order.bindOrderEvents();
  expect(mocks.getPaymentStatus).not.toHaveBeenCalled();
  state.setCart([{ id: "burger-praiano", quantity: 1, price: 43.9 }]);
  await order.openPaymentStep();
  expect(mocks.createOrder).toHaveBeenCalledTimes(1);
  expect(document.getElementById("customer-name").value).toBe("");
});
it("preserves a new cart when confirming the previous purchase", async () => {
  const { state, order } = await setup();
  order.bindOrderEvents();
  await order.openPaymentStep();
  state.setCart([{ id: "burger-praiano", name: "O Praiano", price: 43.9, quantity: 2 }]);
  document.getElementById("confirm-whatsapp-btn").click();
  await vi.advanceTimersByTimeAsync(20);
  expect(state.getCart()[0].quantity).toBe(2);
  expect(window.open).toHaveBeenCalledOnce();
});
it("blocks checkout for an empty cart or closed restaurant", async () => {
  const { state, order } = await setup();
  order.bindOrderEvents();
  state.clearCart();
  document.getElementById("go-to-address-btn").click();
  await order.openPaymentStep();
  document.getElementById("back-to-review-btn").click();
  expect(document.getElementById("review-total").textContent).toContain("0,00");
  state.setCart([{ id: "burger-praiano", quantity: 1, price: 43.9 }]);
  vi.setSystemTime(new Date("2026-01-01T10:00:00-03:00"));
  document.getElementById("go-to-address-btn").click();
  document.getElementById("go-to-review-btn").click();
  await order.openPaymentStep();
  document.getElementById("close-modal-btn").click();
  expect(mocks.createOrder).not.toHaveBeenCalled();
});
it("evaluates America/Sao_Paulo opening, closing and UTC day-transition boundaries regardless of OS timezone", async () => {
  const { isStoreOpenNow } = await import("../scripts/utils.js");
  // Before opening (17:59:59 BRT = 20:59:59 UTC)
  expect(isStoreOpenNow(new Date("2026-01-01T17:59:59-03:00"))).toBe(false);
  // Exact opening boundary (18:00:00 BRT = 21:00:00 UTC)
  expect(isStoreOpenNow(new Date("2026-01-01T18:00:00-03:00"))).toBe(true);
  // Still open after UTC midnight (22:59:59 BRT = 2026-01-02T01:59:59Z)
  expect(isStoreOpenNow(new Date("2026-01-02T01:59:59Z"))).toBe(true);
  // Exact closing boundary (23:00:00 BRT = 2026-01-02T02:00:00Z)
  expect(isStoreOpenNow(new Date("2026-01-02T02:00:00Z"))).toBe(false);
  // Closed after BRT midnight (00:30:00 BRT = 03:30:00 UTC)
  expect(isStoreOpenNow(new Date("2026-01-02T00:30:00-03:00"))).toBe(false);
});

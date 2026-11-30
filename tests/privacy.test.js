import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import { expect, it } from "vitest";
import { translate } from "../scripts/i18n.js";
import { storefrontHtml } from "./storefront-html.js";
import { resolve } from "node:path";

it("provides checkout transparency without mandatory consent and a real policy page", () => {
  const shop = new JSDOM(storefrontHtml()).window.document;
  expect(shop.querySelectorAll('input[type="checkbox"][required]')).toHaveLength(0);
  // Checkout privacy link and consent behavior are exercised in browser checkout tests.
  for (const lang of ["pt-BR", "en-US"]) {
    expect(translate("privacy.notice", lang)).toContain("PagBank");
    expect(translate("privacy.link", lang)).not.toBe("privacy.link");
  }
  const policy = new JSDOM(readFileSync(resolve(process.env.BURGER_BUILD_OUTPUT_DIR || ".vercel/output", "static/privacy.html"), "utf8")).window
    .document;
  expect(policy.documentElement.lang).toBe("pt-BR");
  for (const text of [
    "Dados",
    "finalidades",
    "CPF",
    "telefone",
    "e-mail",
    "PagBank",
    "Retenção",
    "Direitos e atendimento",
    "eliminação",
    "Contato",
  ]) {
    expect(policy.body.textContent.toLocaleLowerCase('pt-BR')).toContain(text.toLocaleLowerCase('pt-BR'));
  }
});

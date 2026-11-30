import { existsSync } from "node:fs";
import { JSDOM } from "jsdom";
import { describe, expect, it } from "vitest";
import { storefrontHtml } from "./storefront-html.js";
import { resolve } from "node:path";

describe("current static storefront", () => {
  const document = new JSDOM(storefrontHtml()).window.document;

  it("renders the approved first paint and a packaged React entry for the menu journey", () => {
    expect(document.querySelector("h1").getAttribute("aria-label")).toBe("GOOD FOOD GOOD TIMES");
    const entry = document.querySelector('script[type="module"][src]');
    expect(entry).not.toBeNull();
    expect(existsSync(resolve(process.env.BURGER_BUILD_OUTPUT_DIR || ".vercel/output", "static", entry.getAttribute("src").slice(1)))).toBe(true);
    expect(document.querySelectorAll('script:not([src])')).toHaveLength(0);
  });

  it("packages the current Hero poster and resolves menu to the same SPA entry", () => {
    const poster = document.querySelector('img[src="/assets/mascots/mascot-recovered-poster-optimized.webp"]');
    expect(poster).not.toBeNull();
    expect(existsSync(resolve(process.env.BURGER_BUILD_OUTPUT_DIR || ".vercel/output", "static", poster.getAttribute("src").slice(1)))).toBe(true);
    expect(storefrontHtml("/menu")).toBe(storefrontHtml("/"));
    // Campaign photographs, SSR nonces and a separate server-rendered menu were
    // retired with that renderer. checkout.spec and frontend-audit.spec exercise
    // the current menu journey, photos and Hero without JavaScript in a browser.
  });
});

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const output = resolve(process.env.BURGER_BUILD_OUTPUT_DIR || ".vercel/output");
const route = process.argv[2] || "/";
// Both official storefront routes use the same static React entry. Rendering
// interactive content belongs to browser tests, not an obsolete SSR function.
if (!["/", "/menu", "/menu/"].includes(route)) throw new Error("Unsupported storefront route.");
process.stdout.write(readFileSync(resolve(output, "static/index.html"), "utf8"));

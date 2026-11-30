import { execFileSync } from "node:child_process";
import { resolve } from "node:path";

// Read the actual packaged static entry; browser suites exercise React hydration.
export function storefrontHtml(path = "/") {
  return execFileSync(process.execPath, [resolve("scripts/render-built-page.mjs"), path], {
    encoding: "utf8",
    windowsHide: true,
  });
}

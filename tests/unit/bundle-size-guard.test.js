import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { initialAssets, overBudget } from "../../scripts/check-bundle-size.js";

// CI-05: the first-load bundle budget guard (scripts/check-bundle-size.js).
describe("bundle-size guard", () => {
  it("counts the entry script, modulepreloads and stylesheets — not lazy or external files", () => {
    const html = `
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link href="https://fonts.googleapis.com/css2?family=X" rel="stylesheet" />
      <link rel="icon" href="/favicon.svg" />
      <link rel="manifest" href="/manifest.json" />
      <script type="module" crossorigin src="/assets/app-abc.js"></script>
      <link rel="modulepreload" crossorigin href="/assets/vendor-def.js">
      <link rel="stylesheet" crossorigin href="/assets/app-123.css">
      <script src="/landing.js?v=2" defer></script>
      <script src="//cdn.example.com/x.js"></script>`;
    expect(initialAssets(html).sort()).toEqual(
      ["/assets/app-123.css", "/assets/app-abc.js", "/assets/vendor-def.js", "/landing.js"].sort());
  });

  it("de-duplicates a file referenced twice", () => {
    expect(initialAssets(`<script src="/a.js"></script><link rel="modulepreload" href="/a.js">`)).toEqual(["/a.js"]);
  });

  it("flags a page over budget and a page with no budget, passes one under", () => {
    expect(overBudget({ "app.html": 100 }, { "app.html": 100 })).toEqual([]);
    expect(overBudget({ "app.html": 101 }, { "app.html": 100 })[0]).toMatch(/app\.html: 101 B gzip > budget 100 B/);
    expect(overBudget({ "new.html": 5 }, {})[0]).toMatch(/new\.html: no budget set/);
  });

  it("every budget in bundle-budget.json is a positive byte count", () => {
    const budget = JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "../../scripts/bundle-budget.json"), "utf8"));
    delete budget._comment;
    expect(Object.keys(budget).sort()).toEqual(["admin.html", "app.html", "index.html"]);
    for (const v of Object.values(budget)) expect(Number.isInteger(v) && v > 0).toBe(true);
  });
});

/**
 * Build-time guard: FAIL the build if a page's FIRST-LOAD bundle grows past its budget.
 *
 * "First load" = the HTML document itself (the landing inlines its CSS) plus every
 * local JS/CSS file it pulls in before anything is lazy-loaded: its <script src>,
 * its <link rel="modulepreload"> chunks and its stylesheets. That is what a visitor downloads before the page works, so it is
 * the number to keep small (CLAUDE.md "keep the entry chunk small"). Lazy route
 * chunks (loaded later via import()) are deliberately not counted.
 *
 * Sizes are GZIP bytes — roughly what goes over the wire from Hosting.
 * Budgets live in scripts/bundle-budget.json (measured size + ~10% headroom).
 * If a page legitimately grows, raise its budget in the same PR and say why.
 *
 * Runs after `vite build` (package.json "build"). The pure helpers are exported
 * so tests/unit/bundle-size-guard.test.js can exercise them without a build.
 */
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";

/** Local JS/CSS paths an HTML page loads up front (absolute "/..." URLs only). */
export function initialAssets(html) {
  const out = new Set();
  const tagRe = /<(script|link)\b[^>]*>/gi;
  for (const [tag, kind] of html.matchAll(tagRe)) {
    if (kind.toLowerCase() === "link") {
      const rel = (tag.match(/\brel="([^"]+)"/i) || [])[1] || "";
      if (!/\b(modulepreload|stylesheet)\b/i.test(rel)) continue;
    }
    const url = (tag.match(/\b(?:src|href)="([^"]+)"/i) || [])[1];
    if (url && /^\/(?!\/)[^?#]+\.(?:js|css)(?:[?#].*)?$/i.test(url)) out.add(url.replace(/[?#].*$/, ""));
  }
  return [...out];
}

/** Pages whose measured size is over budget, plus pages with no budget at all. */
export function overBudget(measured, budget) {
  const problems = [];
  for (const [page, bytes] of Object.entries(measured)) {
    if (!(page in budget)) problems.push(`${page}: no budget set (measured ${bytes} B gzip) — add it to scripts/bundle-budget.json`);
    else if (bytes > budget[page]) problems.push(`${page}: ${bytes} B gzip > budget ${budget[page]} B`);
  }
  return problems;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const dist = join(root, "dist");
  const budget = JSON.parse(readFileSync(join(root, "scripts", "bundle-budget.json"), "utf8"));
  delete budget._comment;
  const measured = {};
  for (const page of Object.keys(budget).concat(["app.html", "admin.html", "index.html"])) {
    const file = join(dist, page);
    if (measured[page] !== undefined || !existsSync(file)) continue;
    const html = readFileSync(file);
    let total = gzipSync(html, { level: 9 }).length;
    for (const url of initialAssets(html.toString("utf8"))) {
      const asset = join(dist, url);
      if (!existsSync(asset)) { console.error(`bundle-size: ${page} references missing ${url}`); process.exit(1); }
      total += gzipSync(readFileSync(asset), { level: 9 }).length;
    }
    measured[page] = total;
  }
  for (const [page, bytes] of Object.entries(measured)) {
    console.log(`bundle-size: ${page} first load ${(bytes / 1024).toFixed(1)} KiB gzip (budget ${(budget[page] / 1024).toFixed(1)} KiB)`);
  }
  const problems = overBudget(measured, budget);
  if (problems.length) {
    console.error("bundle-size: OVER BUDGET\n  " + problems.join("\n  "));
    process.exit(1);
  }
}

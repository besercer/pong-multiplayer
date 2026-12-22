/**
 * Accessibility Audit — runs axe-core on all pages at desktop + mobile viewports.
 *
 * Usage:
 *   npm run a11y:audit                # Scan all pages
 *   npm run a11y:audit -- --page /login  # Scan only /login
 *
 * Requires: Dev server running on http://127.0.0.1:3000
 * Output: Console report + JSON in tests/a11y-reports/ + HTML in coverage/a11y-report.html
 */

import { chromium, type Browser, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import * as fs from "fs";
import * as path from "path";
import type { Result } from "axe-core";

const BASE_URL = "http://127.0.0.1:3000";
const REPORT_DIR = path.resolve("tests/a11y-reports");

const ALL_PAGES = [
  { path: "/", name: "landing" },
  { path: "/login", name: "login" },
  { path: "/register", name: "register" },
  { path: "/lobby", name: "lobby" },
  { path: "/leaderboard", name: "leaderboard" },
  { path: "/profile", name: "profile" },
  { path: "/forgot-password", name: "forgot-password" },
  { path: "/privacy", name: "privacy" },
];

const VIEWPORTS = [
  { width: 320, height: 568, label: "mobile" },
  { width: 768, height: 1024, label: "tablet" },
  { width: 1440, height: 900, label: "desktop" },
];

interface PageResult {
  page: string;
  viewport: string;
  violations: Result[];
  critical: number;
  serious: number;
  moderate: number;
  minor: number;
}

function printViolation(v: Result): void {
  const targets = v.nodes.slice(0, 3).map((n) => n.target.join(" > ")).join("\n         ");
  console.log(`    [${v.impact?.toUpperCase()}] ${v.id}: ${v.description}`);
  console.log(`         ${v.helpUrl}`);
  console.log(`         Elements: ${targets}`);
  if (v.nodes.length > 3) {
    console.log(`         ... and ${v.nodes.length - 3} more`);
  }
}

async function auditPage(page: Page, pageConfig: { path: string; name: string }, viewport: { width: number; height: number; label: string }): Promise<PageResult> {
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  await page.goto(`${BASE_URL}${pageConfig.path}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);

  const results = await new AxeBuilder({ page }).analyze();

  const bySeverity = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const v of results.violations) {
    const impact = v.impact as keyof typeof bySeverity;
    if (impact in bySeverity) bySeverity[impact]++;
  }

  return {
    page: pageConfig.name,
    viewport: viewport.label,
    violations: results.violations,
    ...bySeverity,
  };
}

function buildHtmlReport(results: PageResult[], dateStamp: string): string {
  const totalC = results.reduce((s, r) => s + r.critical, 0);
  const totalS = results.reduce((s, r) => s + r.serious, 0);
  const totalM = results.reduce((s, r) => s + r.moderate, 0);
  const totalm = results.reduce((s, r) => s + r.minor, 0);

  const rows = results.map((r) => {
    const total = r.critical + r.serious + r.moderate + r.minor;
    const cls = r.critical > 0 || r.serious > 0 ? "fail" : total > 0 ? "warn" : "pass";
    const violationList = r.violations.map((v) =>
      `<li><strong>[${(v.impact ?? "").toUpperCase()}]</strong> ${v.id}: ${v.description} <a href="${v.helpUrl}" target="_blank">docs</a> (${v.nodes.length} elements)</li>`,
    ).join("\n");
    return `<tr class="${cls}"><td>${r.page}</td><td>${r.viewport}</td><td>${r.critical}</td><td>${r.serious}</td><td>${r.moderate}</td><td>${r.minor}</td><td>${total}</td></tr>
    ${violationList ? `<tr class="${cls}"><td colspan="7"><ul>${violationList}</ul></td></tr>` : ""}`;
  }).join("\n");

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>A11y Audit Report — ${dateStamp}</title>
<style>
  body { font-family: system-ui, sans-serif; max-width: 960px; margin: 2rem auto; padding: 0 1rem; background: #111; color: #eee; }
  table { width: 100%; border-collapse: collapse; margin: 1rem 0; }
  th, td { padding: 0.5rem; text-align: left; border-bottom: 1px solid #333; }
  th { background: #222; }
  .pass { background: #0a2e1a; }
  .warn { background: #2e2a0a; }
  .fail { background: #2e0a0a; }
  ul { margin: 0.25rem 0; padding-left: 1.5rem; }
  a { color: #22d3ee; }
  .summary { display: flex; gap: 2rem; margin: 1rem 0; }
  .summary div { padding: 1rem; border-radius: 0.5rem; background: #222; }
</style></head><body>
<h1>Accessibility Audit Report</h1>
<p>Date: ${dateStamp} &middot; Target: ${BASE_URL} &middot; Standard: WCAG 2.2 AA</p>
<div class="summary">
  <div>Critical: <strong>${totalC}</strong></div>
  <div>Serious: <strong>${totalS}</strong></div>
  <div>Moderate: <strong>${totalM}</strong></div>
  <div>Minor: <strong>${totalm}</strong></div>
</div>
<table><thead><tr><th>Page</th><th>Viewport</th><th>Crit</th><th>Serious</th><th>Mod</th><th>Minor</th><th>Total</th></tr></thead>
<tbody>${rows}</tbody></table>
</body></html>`;
}

async function main(): Promise<void> {
  // Parse --page argument
  const pageArg = process.argv.find((a) => a.startsWith("--page"));
  let pageFilter: string | null = null;
  if (pageArg) {
    const idx = process.argv.indexOf(pageArg);
    pageFilter = process.argv[idx + 1] || pageArg.split("=")[1];
  }

  const pages = pageFilter
    ? ALL_PAGES.filter((p) => p.path === pageFilter)
    : ALL_PAGES;

  if (pages.length === 0) {
    console.error(`Page "${pageFilter}" not found. Available: ${ALL_PAGES.map((p) => p.path).join(", ")}`);
    process.exit(1);
  }

  if (!fs.existsSync(REPORT_DIR)) {
    fs.mkdirSync(REPORT_DIR, { recursive: true });
  }

  let browser: Browser | null = null;
  const allResults: PageResult[] = [];

  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    const page = await context.newPage();

    console.log("Accessibility Audit");
    console.log("=".repeat(60));
    console.log(`Target: ${BASE_URL}`);
    console.log(`Pages: ${pages.map((p) => p.path).join(", ")}`);
    console.log();

    for (const pageConfig of pages) {
      for (const viewport of VIEWPORTS) {
        const result = await auditPage(page, pageConfig, viewport);
        allResults.push(result);

        const total = result.critical + result.serious + result.moderate + result.minor;
        const status = result.critical > 0 || result.serious > 0 ? "FAIL" : total > 0 ? "WARN" : "PASS";

        console.log(`  ${status}  ${pageConfig.name}@${viewport.label} — ${total} violations (${result.critical}C ${result.serious}S ${result.moderate}M ${result.minor}m)`);

        if (total > 0) {
          for (const v of result.violations) {
            printViolation(v);
          }
          console.log();
        }
      }
    }

    // Save JSON report
    const dateStamp = new Date().toISOString().slice(0, 10);
    const reportData = allResults.map((r) => ({
      page: r.page,
      viewport: r.viewport,
      critical: r.critical,
      serious: r.serious,
      moderate: r.moderate,
      minor: r.minor,
      violations: r.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        description: v.description,
        helpUrl: v.helpUrl,
        nodes: v.nodes.length,
      })),
    }));

    const jsonPath = path.join(REPORT_DIR, `a11y-report-${dateStamp}.json`);
    fs.writeFileSync(jsonPath, JSON.stringify(reportData, null, 2));

    // Save HTML report
    const htmlPath = path.resolve("coverage/a11y-report.html");
    if (!fs.existsSync(path.dirname(htmlPath))) {
      fs.mkdirSync(path.dirname(htmlPath), { recursive: true });
    }
    fs.writeFileSync(htmlPath, buildHtmlReport(allResults, dateStamp));

    console.log(`\nJSON report: ${jsonPath}`);
    console.log(`HTML report: ${htmlPath}`);

    // Summary
    const totalCritical = allResults.reduce((sum, r) => sum + r.critical, 0);
    const totalSerious = allResults.reduce((sum, r) => sum + r.serious, 0);
    const totalModerate = allResults.reduce((sum, r) => sum + r.moderate, 0);
    const totalMinor = allResults.reduce((sum, r) => sum + r.minor, 0);

    console.log(`\n--- Summary ---`);
    console.log(`  Critical: ${totalCritical}`);
    console.log(`  Serious:  ${totalSerious}`);
    console.log(`  Moderate: ${totalModerate}`);
    console.log(`  Minor:    ${totalMinor}`);

    if (totalCritical > 0 || totalSerious > 0) {
      console.log("\nGATE FAILED: Critical or serious violations found!");
      process.exit(1);
    } else {
      console.log("\nGate passed: No critical or serious violations.");
    }
  } finally {
    if (browser) await browser.close();
  }
}

main().catch((err) => {
  console.error("A11y audit failed:", err);
  process.exit(1);
});

/**
 * Performance Smoke Test — measures FCP/LCP for landing page.
 *
 * Usage:
 *   npm run perf:smoke
 *
 * Requires: Dev server running on http://127.0.0.1:3000
 */

import { chromium, type Browser } from "@playwright/test";

const BASE_URL = "http://127.0.0.1:3000";

interface PerfMetrics {
  fcp: number | null;
  lcp: number | null;
  domContentLoaded: number;
  loadComplete: number;
  transferSize: number;
}

async function measurePage(url: string): Promise<PerfMetrics> {
  let browser: Browser | null = null;

  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    const page = await context.newPage();

    await page.goto(url, { waitUntil: "networkidle" });
    await page.waitForTimeout(1000); // Let LCP settle

    const metrics = await page.evaluate(() => {
      const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming;
      const paintEntries = performance.getEntriesByType("paint");
      const fcp = paintEntries.find((e) => e.name === "first-contentful-paint");

      let lcp: number | null = null;
      const lcpEntries = performance.getEntriesByType("largest-contentful-paint");
      if (lcpEntries.length > 0) {
        lcp = lcpEntries[lcpEntries.length - 1].startTime;
      }

      return {
        fcp: fcp ? fcp.startTime : null,
        lcp,
        domContentLoaded: nav.domContentLoadedEventEnd - nav.startTime,
        loadComplete: nav.loadEventEnd - nav.startTime,
        transferSize: nav.transferSize,
      };
    });

    return metrics;
  } finally {
    if (browser) await browser.close();
  }
}

async function main(): Promise<void> {
  console.log("Performance Smoke Test");
  console.log("=".repeat(50));
  console.log(`Target: ${BASE_URL}\n`);

  const pages = [
    { url: `${BASE_URL}/`, name: "Landing" },
    { url: `${BASE_URL}/lobby`, name: "Lobby" },
    { url: `${BASE_URL}/leaderboard`, name: "Leaderboard" },
  ];

  const budgets = { lcp: 2500, fcp: 1800 };
  let hasViolation = false;

  for (const p of pages) {
    const metrics = await measurePage(p.url);
    const fcpStr = metrics.fcp ? `${Math.round(metrics.fcp)}ms` : "N/A";
    const lcpStr = metrics.lcp ? `${Math.round(metrics.lcp)}ms` : "N/A";
    const fcpOk = !metrics.fcp || metrics.fcp <= budgets.fcp;
    const lcpOk = !metrics.lcp || metrics.lcp <= budgets.lcp;

    console.log(`${p.name}:`);
    console.log(`  FCP:  ${fcpStr} ${fcpOk ? "OK" : "OVER BUDGET"}`);
    console.log(`  LCP:  ${lcpStr} ${lcpOk ? "OK" : "OVER BUDGET"}`);
    console.log(`  DCL:  ${Math.round(metrics.domContentLoaded)}ms`);
    console.log(`  Load: ${Math.round(metrics.loadComplete)}ms`);
    console.log();

    if (!fcpOk || !lcpOk) hasViolation = true;
  }

  console.log(`Budgets: FCP <= ${budgets.fcp}ms, LCP <= ${budgets.lcp}ms`);
  if (hasViolation) {
    console.log("WARN: Some metrics exceed budgets!");
  } else {
    console.log("All metrics within budget.");
  }
}

main().catch((err) => {
  console.error("Performance smoke test failed:", err);
  process.exit(1);
});

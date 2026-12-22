/**
 * Visual Diff System — compares current screenshots against baselines.
 *
 * Usage:
 *   npm run visual:diff     # Compare against baselines
 *
 * Requires: Dev server running on http://127.0.0.1:3000
 * Requires: Baselines in tests/visual-baselines/ (run visual:baseline first)
 * Output: tests/visual-diffs/[page]-[width]-diff.png (only for changed pages)
 */

import { chromium, type Browser } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";
import { PNG } from "pngjs";
import pixelmatch from "pixelmatch";

const BASE_URL = "http://127.0.0.1:3000";
const BASELINE_DIR = path.resolve("tests/visual-baselines");
const DIFF_DIR = path.resolve("tests/visual-diffs");
const THRESHOLD = 0.05; // 5% pixel difference tolerance

const VIEWPORTS = [
  { width: 320, height: 568, label: "320" },
  { width: 768, height: 1024, label: "768" },
  { width: 1440, height: 900, label: "1440" },
];

const PAGES = [
  { path: "/", name: "landing" },
  { path: "/login", name: "login" },
  { path: "/register", name: "register" },
  { path: "/lobby", name: "lobby" },
  { path: "/leaderboard", name: "leaderboard" },
  { path: "/profile", name: "profile" },
  { path: "/privacy", name: "privacy" },
];

interface DiffResult {
  page: string;
  viewport: string;
  diffPercent: number;
  status: "unchanged" | "changed" | "missing-baseline";
}

async function runDiff(): Promise<void> {
  if (!fs.existsSync(BASELINE_DIR)) {
    console.error("No baselines found. Run `npm run visual:baseline` first.");
    process.exit(1);
  }

  if (!fs.existsSync(DIFF_DIR)) {
    fs.mkdirSync(DIFF_DIR, { recursive: true });
  }

  let browser: Browser | null = null;
  const results: DiffResult[] = [];

  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    const page = await context.newPage();

    for (const pageConfig of PAGES) {
      for (const viewport of VIEWPORTS) {
        const filename = `${pageConfig.name}-${viewport.label}.png`;
        const baselinePath = path.join(BASELINE_DIR, filename);

        if (!fs.existsSync(baselinePath)) {
          results.push({
            page: pageConfig.name,
            viewport: viewport.label,
            diffPercent: 100,
            status: "missing-baseline",
          });
          console.log(`  MISS  ${filename} — no baseline`);
          continue;
        }

        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto(`${BASE_URL}${pageConfig.path}`, { waitUntil: "networkidle" });
        await page.waitForTimeout(500);

        const currentBuffer = await page.screenshot({ fullPage: true });
        const currentPng = PNG.sync.read(currentBuffer);
        const baselinePng = PNG.sync.read(fs.readFileSync(baselinePath));

        // Handle size differences by using the smaller dimensions
        const width = Math.min(currentPng.width, baselinePng.width);
        const height = Math.min(currentPng.height, baselinePng.height);

        if (currentPng.width !== baselinePng.width || currentPng.height !== baselinePng.height) {
          results.push({
            page: pageConfig.name,
            viewport: viewport.label,
            diffPercent: 100,
            status: "changed",
          });
          console.log(`  SIZE  ${filename} — dimensions changed (${baselinePng.width}x${baselinePng.height} → ${currentPng.width}x${currentPng.height})`);
          continue;
        }

        const diffPng = new PNG({ width, height });
        const diffPixels = pixelmatch(
          currentPng.data,
          baselinePng.data,
          diffPng.data,
          width,
          height,
          { threshold: 0.1 },
        );

        const totalPixels = width * height;
        const diffPercent = (diffPixels / totalPixels) * 100;

        if (diffPercent > THRESHOLD * 100) {
          const diffPath = path.join(DIFF_DIR, `${pageConfig.name}-${viewport.label}-diff.png`);
          fs.writeFileSync(diffPath, PNG.sync.write(diffPng));

          results.push({
            page: pageConfig.name,
            viewport: viewport.label,
            diffPercent,
            status: "changed",
          });
          console.log(`  DIFF  ${filename} — ${diffPercent.toFixed(2)}% changed`);
        } else {
          results.push({
            page: pageConfig.name,
            viewport: viewport.label,
            diffPercent,
            status: "unchanged",
          });
          console.log(`  OK    ${filename} — ${diffPercent.toFixed(2)}% (within threshold)`);
        }
      }
    }

    // Summary
    const changed = results.filter((r) => r.status === "changed");
    const missing = results.filter((r) => r.status === "missing-baseline");
    const unchanged = results.filter((r) => r.status === "unchanged");

    console.log(`\n--- Summary ---`);
    console.log(`  Unchanged: ${unchanged.length}`);
    console.log(`  Changed:   ${changed.length}`);
    console.log(`  Missing:   ${missing.length}`);

    if (changed.length > 0) {
      console.log(`\nDiff images saved to: ${DIFF_DIR}`);
    }
  } finally {
    if (browser) await browser.close();
  }
}

runDiff().catch((err) => {
  console.error("Visual diff failed:", err);
  process.exit(1);
});

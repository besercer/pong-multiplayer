/**
 * Visual Baseline System — captures screenshots of all pages at 3 viewports.
 *
 * Usage:
 *   npm run visual:baseline        # Capture new baselines
 *   npm run visual:baseline -- --update  # Overwrite existing baselines
 *
 * Requires: Dev server running on http://127.0.0.1:3000
 * Output: tests/visual-baselines/[page]-[width].png
 */

import { chromium, type Browser, type Page } from "@playwright/test";
import * as fs from "fs";
import * as path from "path";

const BASE_URL = "http://127.0.0.1:3000";
const OUTPUT_DIR = path.resolve("tests/visual-baselines");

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

async function checkProgrammatic(page: Page): Promise<{
  horizontalScroll: boolean;
  smallTouchTargets: string[];
}> {
  const horizontalScroll = await page.evaluate(() => {
    return document.documentElement.scrollWidth > document.documentElement.clientWidth;
  });

  const smallTouchTargets = await page.evaluate(() => {
    const interactiveSelectors = "a, button, [role='button'], input, select, textarea, [tabindex]";
    const elements = document.querySelectorAll(interactiveSelectors);
    const small: string[] = [];
    elements.forEach((el) => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && (rect.width < 44 || rect.height < 44)) {
        const tag = el.tagName.toLowerCase();
        const id = el.id ? `#${el.id}` : "";
        const cls = el.className && typeof el.className === "string"
          ? `.${el.className.split(" ").slice(0, 2).join(".")}`
          : "";
        const text = el.textContent?.trim().slice(0, 30) || "";
        small.push(`${tag}${id}${cls} (${Math.round(rect.width)}x${Math.round(rect.height)}) "${text}"`);
      }
    });
    return small;
  });

  return { horizontalScroll, smallTouchTargets };
}

async function captureBaselines(): Promise<void> {
  const isUpdate = process.argv.includes("--update");

  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  let browser: Browser | null = null;

  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    const page = await context.newPage();

    let totalScreenshots = 0;
    let totalIssues = 0;

    for (const pageConfig of PAGES) {
      for (const viewport of VIEWPORTS) {
        const filename = `${pageConfig.name}-${viewport.label}.png`;
        const filepath = path.join(OUTPUT_DIR, filename);

        if (fs.existsSync(filepath) && !isUpdate) {
          console.log(`  SKIP  ${filename} (exists, use --update to overwrite)`);
          continue;
        }

        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto(`${BASE_URL}${pageConfig.path}`, { waitUntil: "networkidle" });
        await page.waitForTimeout(500); // Let animations settle

        await page.screenshot({ path: filepath, fullPage: true });
        totalScreenshots++;
        console.log(`  SAVED ${filename}`);

        // Programmatic checks at mobile viewport
        if (viewport.width <= 375) {
          const checks = await checkProgrammatic(page);
          if (checks.horizontalScroll) {
            console.log(`  WARN  ${pageConfig.name}@${viewport.label}: horizontal scroll detected!`);
            totalIssues++;
          }
          if (checks.smallTouchTargets.length > 0) {
            console.log(`  WARN  ${pageConfig.name}@${viewport.label}: ${checks.smallTouchTargets.length} touch targets < 44px:`);
            checks.smallTouchTargets.slice(0, 5).forEach((t) => console.log(`         - ${t}`));
            totalIssues++;
          }
        }
      }
    }

    console.log(`\nDone: ${totalScreenshots} screenshots saved, ${totalIssues} issues found.`);
  } finally {
    if (browser) await browser.close();
  }
}

captureBaselines().catch((err) => {
  console.error("Visual baseline capture failed:", err);
  process.exit(1);
});

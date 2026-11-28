#!/usr/bin/env node
/**
 * VB-013: Live-site final regression script (no-Nano path, desktop + mobile).
 * Runs Playwright against https://veilbench-hybrid-ai.web.app/ and writes a Markdown report
 * + screenshots to docs/submission/regression/ (never adds external requests).
 *
 * Usage: node scripts/final-regression.mjs [url]
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const targetUrl = process.argv[2] || 'https://veilbench-hybrid-ai.web.app/';
const outDir = join(process.cwd(), 'docs', 'submission', 'regression');
mkdirSync(outDir, { recursive: true });

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('Playwright is not installed in node_modules; run `npm run e2e -- install chromium` first.');
  process.exit(1);
}

const results = [];
const viewports = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'mobile', width: 390, height: 844 },
];

const browser = await chromium.launch({ headless: true });
try {
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await context.newPage();
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    const t0 = Date.now();
    await page.goto(targetUrl, { waitUntil: 'networkidle', timeout: 30_000 });
    const loadMs = Date.now() - t0;
    const title = await page.title();
    await page.screenshot({ path: join(outDir, `${vp.name}-home.png`), fullPage: false });

    const demoBtn = page.getByRole('button', { name: /Run the 30-second demo/i }).first();
    let demoRan = false;
    if (await demoBtn.isVisible().catch(() => false)) {
      await demoBtn.click();
      await page.waitForTimeout(6000);
      demoRan = true;
      await page.screenshot({ path: join(outDir, `${vp.name}-demo.png`), fullPage: false });
    }

    results.push({
      viewport: vp.name,
      loadMs,
      title,
      demoRan,
      consoleErrorCount: consoleErrors.length,
    });
    await context.close();
  }
} finally {
  await browser.close();
}

const report = [
  `# Final Live Regression Report`,
  ``,
  `- **URL:** ${targetUrl}`,
  `- **Timestamp (UTC):** ${new Date().toISOString()}`,
  ``,
  `| Viewport | Load (ms) | Title | Demo Clicked | Console Errors |`,
  `| :--- | ---: | :--- | :---: | ---: |`,
  ...results.map((r) => `| ${r.viewport} | ${r.loadMs} | ${r.title} | ${r.demoRan ? 'Yes' : 'No'} | ${r.consoleErrorCount} |`),
].join('\n');

writeFileSync(join(outDir, 'REPORT.md'), report + '\n', 'utf8');
console.log(report);

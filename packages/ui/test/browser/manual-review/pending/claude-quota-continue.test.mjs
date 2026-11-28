// QC-01..: banner kuota Claude + centang lanjut otomatis (docs/fungu/claude-quota-continue.md).
// Fixture memakai state lokal; yang diuji adalah tampilan dan interaksi checkbox, bukan timer.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("../../../../../../", import.meta.url));
const entry = "/packages/ui/test/browser/manual-review/pending/claude-quota-continue.fixture.tsx";
let server;
let browser;
let origin;

before(async () => {
  server = await createServer({
    root,
    configFile: false,
    plugins: [
      react(),
      tailwindcss(),
      {
        name: "claude-quota-fixture",
        configureServer(vite) {
          vite.middlewares.use(async (req, res, next) => {
            if (!req.url?.startsWith("/fixture?")) return next();
            res.setHeader("Content-Type", "text/html");
            res.end(
              await vite.transformIndexHtml(
                req.url,
                `<html><head><meta name="viewport" content="width=device-width, initial-scale=1" /></head><body><div id="root"></div><script type="module" src="${entry}"></script></body></html>`,
              ),
            );
          });
        },
      },
    ],
    resolve: { alias: { "@": `${root}packages/ui/src` } },
    optimizeDeps: { entries: [entry.slice(1)] },
    server: { host: "127.0.0.1", port: 0 },
  });
  await server.listen();
  origin = server.resolvedUrls.local[0];
  browser = await chromium.launch(
    process.env.CHROME_EXECUTABLE_PATH
      ? { executablePath: process.env.CHROME_EXECUTABLE_PATH }
      : { channel: "chrome" },
  );
});

after(async () => {
  await browser?.close();
  await server?.close();
});

const artifacts = join(tmpdir(), "zcode-claude-quota-continue");

for (const width of [390, 1200]) {
  for (const theme of ["light", "dark"]) {
    test(`QC ${width}/${theme}`, async () => {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      page.setDefaultTimeout(8000);
      try {
        // Muat pertama bisa lambat karena Vite meng-optimize dependency dari cache dingin.
        await page.goto(`${origin}fixture?theme=${theme}`, { timeout: 60_000 });
        const banners = page.locator('[data-testid="claude-quota-continue-banner"]');
        await banners.first().waitFor();
        // Interaktif + menunggu + reset tidak dikenal + berhenti.
        assert.equal(await banners.count(), 4);

        const interactive = page.locator('[data-testid="quota-interactive"]');
        const checkbox = interactive.locator('[data-testid="claude-quota-continue-checkbox"]');
        assert.equal(await checkbox.getAttribute("aria-checked"), "false");
        // Status menunggu hanya muncul setelah dicentang.
        assert.equal(await interactive.locator('[role="status"]').count(), 0);
        await checkbox.click();
        await interactive.locator('[role="status"]').waitFor();
        assert.match(
          await interactive.locator('[role="status"]').textContent(),
          /next attempt|Waiting/i,
        );

        const waiting = page.locator('[data-testid="quota-waiting"]');
        assert.match(await waiting.textContent(), /5-hour limit/);
        assert.match(await waiting.textContent(), /Quota returns around/);

        const unknown = page.locator('[data-testid="quota-unknown-reset"]');
        assert.match(await unknown.textContent(), /5 minutes/);

        const stopped = page.locator('[data-testid="quota-stopped"]');
        assert.match(await stopped.textContent(), /12 hours/);

        // Tombol manual tetap tersedia di semua keadaan.
        assert.equal(await page.locator('[data-testid="claude-quota-continue-now"]').count(), 4);
        assert.equal(
          await page.locator("body").evaluate((el) => el.scrollWidth <= window.innerWidth),
          true,
        );

        await mkdir(artifacts, { recursive: true });
        await page.screenshot({ path: join(artifacts, `${width}-${theme}.png`), fullPage: true });
      } finally {
        await page.close();
      }
    });
  }
}

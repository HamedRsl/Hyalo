// Build the documentation before running this keyboard/pointer smoke test.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve, sep } from 'node:path';

const tools = process.env.HYALO_BROWSER_TOOLS;
if (!tools) throw new Error('Set HYALO_BROWSER_TOOLS to the Playwright tools directory.');
const { chromium } = createRequire(join(tools, 'package.json'))('playwright');
const root = resolve(process.env.HYALO_DOCS_DIR ?? 'dist/docs/browser');
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html' };
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const path = resolve(root, '.' + url.pathname);
  if (path !== root && !path.startsWith(root + sep)) return response.writeHead(403).end();
  const file = extname(path) ? path : join(path, 'index.html');
  try {
    const body = await readFile(file);
    response
      .writeHead(200, {
        'content-type': types[extname(file)] ?? 'application/octet-stream',
      })
      .end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((ready) => server.listen(0, '127.0.0.1', ready));
let browser;
try {
  browser = await chromium.launch({ channel: process.env.HYALO_CHROMIUM_CHANNEL ?? 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`http://127.0.0.1:${server.address().port}/components/button`, {
    waitUntil: 'domcontentloaded',
  });
  const button = page.locator('docs-button-page button.hy-button:enabled').first();
  await button.waitFor();
  // Ignore hundreds of surrounding doc navigation controls for this isolated Tab test.
  await button.evaluate((target) => {
    target.setAttribute('data-focus-test', '');
    const start = document.createElement('span');
    start.tabIndex = -1;
    target.before(start);
    start.focus();
  });
  const snapshot = () =>
    button.evaluate((target) => ({
      focused: target === document.activeElement,
      native: target.matches(':focus-visible'),
      reflected: target.hasAttribute('data-focus-visible'),
      monitored: target.classList.contains('cdk-keyboard-focused'),
    }));
  await page.keyboard.press('Tab');
  await button.evaluate((target) => {
    if (document.activeElement !== target) throw new Error('Tab did not reach demo');
  });
  await page.waitForFunction(
    () => document.activeElement?.hasAttribute('data-focus-visible'),
    null,
    { timeout: 5000 },
  );
  const keyboard = await snapshot();
  assert.ok(keyboard.focused && keyboard.native && keyboard.reflected);
  await page.keyboard.press('Tab');
  await page.waitForFunction(
    () => !document.querySelector('[data-focus-test][data-focus-visible]'),
    null,
    { timeout: 5000 },
  );
  await button.click();
  const pointer = await snapshot();
  assert.ok(pointer.focused && !pointer.native && !pointer.reflected);
  console.log(
    JSON.stringify(
      { browser: browser.version(), keyboard, pointer, output: dirname(root) },
      null,
      2,
    ),
  );
} finally {
  await browser?.close();
  await new Promise((done) => server.close(done));
}

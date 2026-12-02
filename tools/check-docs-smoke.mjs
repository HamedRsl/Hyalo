import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, relative, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const dist = resolve('dist/docs');
const browserDir = resolve(dist, 'browser');
const manifest = JSON.parse(await readFile(resolve(dist, 'prerendered-routes.json'), 'utf8'));
const routes = Object.keys(manifest.routes).sort();
assert.ok(
  routes.length > 0,
  'No prerendered docs routes were found. Run npm run build:docs first.',
);
const documents = new Set(routes.map((route) => route.replace(/\/$/u, '') || '/'));
const contentTypes = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
};
const server = createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const route = path.replace(/\/$/u, '') || '/';
    const name = documents.has(route) ? route.replace(/\/$/u, '') + '/index.html' : path;
    const file = resolve(browserDir, '.' + name);
    const fromRoot = relative(browserDir, file);
    if (fromRoot === '..' || fromRoot.startsWith('..' + sep))
      throw new Error('Outside build output');
    const data = await readFile(file);
    response.writeHead(200, {
      'Content-Type': contentTypes[extname(file)] ?? 'application/octet-stream',
    });
    response.end(data);
  } catch {
    response.writeHead(404).end();
  }
});

async function visit(context, origin, route, { dir, lang }) {
  const page = await context.newPage();
  const problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('requestfailed', (request) => {
    problems.push(request.failure()?.errorText + ' ' + request.url());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(response.status() + ' ' + response.url());
  });

  try {
    const response = await page.goto(new URL(route, origin).href);
    assert.ok(response?.ok(), 'The prerendered page did not load');
    await page.getByRole('button', { name: 'Display settings' }).click();
    const settings = page.locator('.settings');
    await settings.waitFor();
    if (lang === 'fa') {
      const locale = settings.getByRole('combobox', { name: 'Locale', exact: true });
      if (await locale.evaluate((element) => element.tagName === 'SELECT')) {
        await locale.selectOption('fa');
      } else {
        await locale.click();
        await settings.getByRole('option', { name: 'فارسی', exact: true }).click();
      }
      await settings.getByRole('radio', { name: 'RTL', exact: true }).check();
    }
    await page.waitForFunction(
      ({ dir, lang }) =>
        document.documentElement.dir === dir && document.documentElement.lang === lang,
      { dir, lang },
    );
    await page.keyboard.press('Escape');
    await page.waitForLoadState('networkidle');
  } catch (error) {
    problems.push(error.message);
  } finally {
    await page.close();
  }
  return problems;
}

await new Promise((resolveListen, rejectListen) => {
  server.once('error', rejectListen);
  server.listen(0, '127.0.0.1', resolveListen);
});
let browser;
try {
  const origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch();
  const modes = [
    { dir: 'ltr', lang: 'en' },
    { dir: 'rtl', lang: 'fa' },
  ];
  const cases = modes.flatMap((mode) => routes.map((route) => ({ route, mode })));
  const failures = [];
  await Promise.all(
    Array.from({ length: 4 }, async (_, worker) => {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      context.setDefaultTimeout(10_000);
      try {
        for (let index = worker; index < cases.length; index += 4) {
          const { route, mode } = cases[index];
          const errors = await visit(context, origin, route, mode);
          if (errors.length)
            failures.push(mode.dir + '/' + mode.lang + ' ' + route + '\n  ' + errors.join('\n  '));
        }
      } finally {
        await context.close();
      }
    }),
  );
  for (const failure of failures) console.error(failure);
  console.log(cases.length - failures.length + ' of ' + cases.length + ' docs route checks passed');
  if (failures.length) process.exitCode = 1;
} finally {
  await browser?.close();
  server.close();
}

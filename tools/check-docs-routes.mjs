// Opens every prerendered docs route in Chromium, first in English and left to right,
// then in Persian and right to left, and fails on page errors, console errors and
// failed requests. Run `npm run build` first. Browser tools stay opt-in: set
// HYALO_BROWSER_TOOLS to a directory with playwright installed (see docs/verification.md).
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile, readdir } from 'node:fs/promises';
import { extname, join, relative, resolve, sep } from 'node:path';

const tools = process.env.HYALO_BROWSER_TOOLS;
if (!tools) throw new Error('Set HYALO_BROWSER_TOOLS to a directory containing playwright');
const { chromium } = createRequire(join(tools, 'package.json'))('playwright');
const root = resolve(process.env.HYALO_DOCS_DIR ?? 'dist/docs/browser');

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

// Every folder with an index.html is a prerendered route. Angular writes a redirect route
// as a page that refreshes to its target, so that route is expected to end at the target.
async function findRoutes(dir) {
  const routes = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const child = join(dir, entry.name);
    const html = await readFile(join(child, 'index.html'), 'utf8').catch(() => null);
    if (html !== null) {
      const path = '/' + relative(root, child).split(sep).join('/');
      const target = /http-equiv="refresh" content="0; url=([^"]+)"/.exec(html)?.[1];
      routes.push({ path, end: target ?? path });
    }
    routes.push(...(await findRoutes(child)));
  }
  return routes;
}

// A static server like the production host: real files first, then the prerendered
// index.html of a route, then the client-side shell for any other route.
function serve() {
  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = resolve(root, '.' + path);
    if (!file.startsWith(root)) {
      response.writeHead(403).end();
      return;
    }
    // Only a path without a file extension can be an app route; a missing file stays a 404.
    const shell = extname(path) ? [] : [join(root, 'index.csr.html')];
    for (const candidate of [file, join(file, 'index.html'), ...shell]) {
      const body = await readFile(candidate).catch(() => null);
      if (!body) continue;
      response.writeHead(200, {
        'content-type': types[extname(candidate)] ?? 'application/octet-stream',
      });
      response.end(body);
      return;
    }
    response.writeHead(404).end();
  });
  return new Promise((done) => server.listen(0, '127.0.0.1', () => done(server)));
}

// Records everything that went wrong on a page while `run` was active.
function watch(page, problems, label) {
  const add = (kind, text) => problems.push({ route: label(), kind, text: text.slice(0, 300) });
  page.on('pageerror', (error) => add('page error', String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') add('console error', message.text());
  });
  page.on('requestfailed', (request) => {
    // A request the page itself cancels while navigating is not a failure.
    if (request.failure()?.errorText !== 'net::ERR_ABORTED') add('failed request', request.url());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) add('failed request', `${response.status()} ${response.url()}`);
  });
}

// Waits until the route has rendered a new heading and the page has settled. A route that never
// gets there is reported, and the check moves on to the next one. The old heading is marked
// first, because inside the app the URL changes before the new page renders.
async function waitForPage(page, route, problems, label) {
  try {
    await page.waitForFunction((path) => location.pathname === path, route, { timeout: 15000 });
    await page.locator('h1:not([data-route-check])').first().waitFor({ timeout: 15000 });
    await page.waitForLoadState('networkidle', { timeout: 15000 });
    // Leave time for errors thrown after the first render, such as in timers or effects.
    await page.waitForTimeout(300);
  } catch (error) {
    const where = await page.evaluate(() => location.pathname).catch(() => '?');
    problems.push({
      route: label,
      kind: 'did not load',
      text: `at ${where}: ${String(error).split('\n')[0]}`,
    });
  }
  await page.evaluate(() =>
    document.querySelectorAll('h1').forEach((h) => h.setAttribute('data-route-check', '')),
  );
}

const routes = (await findRoutes(root)).sort((a, b) => a.path.localeCompare(b.path));
if (!routes.length) throw new Error(`No prerendered routes in ${root}. Run npm run build first.`);
const server = await serve();
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const problems = [];
let current = '';

try {
  // English, left to right: a full page load per route, so prerendering and hydration are covered.
  const ltr = await browser.newPage();
  watch(ltr, problems, () => `ltr ${current}`);
  for (const { path, end } of [{ path: '/', end: '/' }, ...routes]) {
    current = path;
    await ltr.goto(base + path);
    await waitForPage(ltr, end, problems, `ltr ${path}`);
  }

  // Persian, right to left: choose both in the display settings once, then move through the
  // routes inside the app, because a full reload resets the settings.
  const rtl = await browser.newPage();
  current = '/';
  watch(rtl, problems, () => `rtl ${current}`);
  await rtl.goto(base + '/');
  await waitForPage(rtl, '/', problems, 'rtl /');
  await rtl.getByRole('button', { name: 'Display settings' }).click();
  await rtl.locator('hy-segmented[aria-label="Direction"] label', { hasText: 'RTL' }).click();
  await rtl.getByRole('combobox', { name: 'Locale' }).click();
  await rtl.getByRole('option', { name: 'فارسی' }).click();
  await rtl.keyboard.press('Escape');
  for (const { path, end } of routes) {
    current = path;
    await rtl.evaluate((to) => {
      history.pushState(null, '', to);
      dispatchEvent(new PopStateEvent('popstate'));
    }, path);
    await waitForPage(rtl, end, problems, `rtl ${path}`);
    const html = await rtl.evaluate(() => [
      document.documentElement.dir,
      document.documentElement.lang,
    ]);
    if (html.join() !== 'rtl,fa')
      problems.push({ route: `rtl ${path}`, kind: 'setting lost', text: html.join() });
  }
} finally {
  await browser.close();
  server.close();
}

console.log(
  `Opened ${routes.length + 1} routes in English (LTR) and ${routes.length} in Persian (RTL).`,
);
if (problems.length) {
  for (const { route, kind, text } of problems) console.error(`${route}: ${kind}: ${text}`);
  console.error(`${problems.length} problem(s).`);
  process.exit(1);
}
console.log('No page errors, console errors or failed requests.');

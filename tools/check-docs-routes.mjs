// Opens every prerendered docs route in Chromium, first in English and left to right,
// then in Persian and right to left, and fails on page errors, console errors and
// failed requests. Run `npm run build` first. Browser tools stay opt-in: set
// HYALO_BROWSER_TOOLS to a directory with playwright installed (see docs/verification.md).
import { createRequire } from 'node:module';
import { checkReducedMotion } from './check-reduced-motion.mjs';
import { checkStaggerFlip } from './check-stagger-flip.mjs';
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
    let path;
    try {
      path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    } catch {
      response.writeHead(400).end();
      return;
    }
    const file = resolve(root, '.' + path);
    if (file !== root && !file.startsWith(root + sep)) {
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

// Records everything that went wrong on a page, under the route open at that moment, and
// counts the requests still in flight so each route can be given time to settle.
function watch(page, problems, label) {
  const add = (kind, text) => problems.push({ route: label(), kind, text: text.slice(0, 300) });
  const traffic = { open: 0, last: Date.now() };
  const done = () => {
    traffic.open = Math.max(0, traffic.open - 1);
    traffic.last = Date.now();
  };
  page.on('pageerror', (error) => add('page error', String(error)));
  page.on('console', (message) => {
    if (message.type() === 'error') add('console error', message.text());
  });
  page.on('request', () => {
    traffic.open += 1;
    traffic.last = Date.now();
  });
  page.on('requestfinished', done);
  page.on('requestfailed', (request) => {
    done();
    // A request the page itself cancels while navigating is not a failure.
    if (request.failure()?.errorText !== 'net::ERR_ABORTED') add('failed request', request.url());
  });
  page.on('response', (response) => {
    if (response.status() >= 400) add('failed request', `${response.status()} ${response.url()}`);
  });
  return traffic;
}

// Waits until no request has been in flight for half a second and at least a second has
// passed, so errors from timers, effects and late requests land under the route that caused
// them. Playwright's networkidle cannot do this: inside the app it is reached only once.
async function settle(page, traffic) {
  const start = Date.now();
  while (Date.now() - start < 15000) {
    const quiet = traffic.open === 0 && Date.now() - traffic.last >= 500;
    if (quiet && Date.now() - start >= 1000) return;
    await page.waitForTimeout(100);
  }
  throw new Error('requests still in flight after 15 s');
}

// Waits until the route has rendered a new heading and the page has settled. A route that never
// gets there is reported, and the check moves on to the next one. The old heading is marked
// first, because inside the app the URL changes before the new page renders.
async function waitForPage(page, traffic, route, problems, label) {
  try {
    await page.waitForFunction((path) => location.pathname === path, route, { timeout: 15000 });
    await page.locator('h1:not([data-route-check])').first().waitFor({ timeout: 15000 });
    await settle(page, traffic);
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

// Exercise the real demo from the production build without Angular debug APIs.
async function checkVirtualScroller(page, direction, problems) {
  const route = direction + ' /components/virtual-scroller';
  try {
    await page.getByRole('button', { name: 'Horizontal', exact: true }).click({ timeout: 5000 });
    const viewport = page.getByRole('list', { name: 'Workspace activity' });
    await viewport.locator('[aria-posinset="1"]').waitFor({ timeout: 5000 });
    await page
      .getByRole('button', { name: 'Go to row 5001', exact: true })
      .click({ timeout: 5000 });
    const target = viewport.locator('[aria-posinset="5001"]');
    await target.waitFor({ timeout: 5000 });
    const geometry = await target.evaluate((row) => {
      const viewport = row.closest('cdk-virtual-scroll-viewport');
      const card = row.querySelector('.virtual-item');
      const rowBox = row.getBoundingClientRect();
      const bounds = viewport.getBoundingClientRect();
      return {
        itemHeight: row.clientHeight,
        cardHeight: card.getBoundingClientRect().height,
        viewportHeight: viewport.clientHeight,
        inView: rowBox.right > bounds.left && rowBox.left < bounds.right,
        offset: viewport.scrollLeft,
      };
    });
    if (
      Math.abs(geometry.itemHeight - geometry.viewportHeight) > 1 ||
      Math.abs(geometry.cardHeight - geometry.itemHeight) > 1 ||
      !geometry.inView ||
      (direction === 'rtl' ? geometry.offset >= 0 : geometry.offset <= 0)
    ) {
      throw new Error(JSON.stringify(geometry));
    }
  } catch (error) {
    problems.push({ route, kind: 'virtual scroller', text: String(error).split('\n')[0] });
  }
}

function report(opened, problems) {
  console.log(`Opened ${opened.ltr} routes in English (LTR) and ${opened.rtl} in Persian (RTL).`);
  if (!problems.length) {
    console.log('No page errors, console errors or failed requests.');
    return;
  }
  for (const { route, kind, text } of problems) console.error(`${route}: ${kind}: ${text}`);
  console.error(`${problems.length} problem(s).`);
  process.exitCode = 1;
}

const found = (await findRoutes(root)).sort((a, b) => a.path.localeCompare(b.path));
if (!found.length) throw new Error(`No prerendered routes in ${root}. Run npm run build first.`);
const home = { path: '/', end: '/' };
const server = await serve();
const base = `http://127.0.0.1:${server.address().port}`;
const onlyMotion = process.argv.includes('--motion');
const executablePath = process.env.HYALO_CHROMIUM_EXECUTABLE;
const channel = process.env.HYALO_CHROMIUM_CHANNEL;
const browser = await chromium.launch(
  executablePath ? { executablePath } : channel ? { channel } : {},
);
const problems = [];
let current = '';
const opened = { ltr: 0, rtl: 0 };

try {
  current = 'reduced-motion checks';
  await checkReducedMotion(browser, base);
  current = 'stagger and FLIP checks';
  await checkStaggerFlip(browser, base);

  if (!onlyMotion) {
    // English, left to right: a full page load per route, so prerendering and hydration are covered.
    const ltr = await browser.newPage();
    const ltrTraffic = watch(ltr, problems, () => `ltr ${current}`);
    for (const { path, end } of [home, ...found]) {
      current = path;
      await ltr.goto(base + path);
      await waitForPage(ltr, ltrTraffic, end, problems, `ltr ${path}`);
      if (path === '/components/virtual-scroller') await checkVirtualScroller(ltr, 'ltr', problems);
      opened.ltr += 1;
    }
    await ltr.close();

    // Persian, right to left: choose both in the display settings once, then move through the
    // routes inside the app, because a full reload resets the settings. Home comes last, so it
    // is also rendered fresh in Persian.
    const rtl = await browser.newPage();
    current = '/ (setup)';
    const rtlTraffic = watch(rtl, problems, () => `rtl ${current}`);
    await rtl.goto(base + '/');
    await waitForPage(rtl, rtlTraffic, '/', problems, 'rtl / (setup)');
    await rtl.getByRole('button', { name: 'Display settings' }).click();
    await rtl.locator('hy-segmented[aria-label="Direction"] label', { hasText: 'RTL' }).click();
    await rtl.getByRole('combobox', { name: 'Locale' }).click();
    await rtl.getByRole('option', { name: 'فارسی' }).click();
    await rtl.keyboard.press('Escape');
    for (const { path, end } of [...found, home]) {
      current = path;
      await rtl.evaluate((to) => {
        history.pushState(null, '', to);
        dispatchEvent(new PopStateEvent('popstate'));
      }, path);
      await waitForPage(rtl, rtlTraffic, end, problems, `rtl ${path}`);
      if (path === '/components/virtual-scroller') await checkVirtualScroller(rtl, 'rtl', problems);
      opened.rtl += 1;
      const html = await rtl.evaluate(() => [
        document.documentElement.dir,
        document.documentElement.lang,
      ]);
      if (html.join() !== 'rtl,fa')
        problems.push({ route: `rtl ${path}`, kind: 'setting lost', text: html.join() });
    }
  }
} catch (error) {
  // A step outside a route, such as choosing the settings, failed: the run is incomplete.
  problems.push({ route: `stopped at ${current}`, kind: 'check stopped', text: String(error) });
} finally {
  await browser.close();
  server.close();
  if (!onlyMotion || problems.length) report(opened, problems);
}

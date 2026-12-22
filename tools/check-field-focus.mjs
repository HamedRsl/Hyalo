// Build the documentation before running this #108 browser regression.
// HYALO_BROWSER_TOOLS points at an existing workspace containing playwright.
// Optional HYALO_DOCS_URL uses an already running loopback docs server.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, resolve, sep } from 'node:path';

const tools = process.env.HYALO_BROWSER_TOOLS;
if (!tools) throw new Error('Set HYALO_BROWSER_TOOLS to the Playwright tools directory.');
const { chromium } = createRequire(join(tools, 'package.json'))('playwright');
const root = resolve(process.env.HYALO_DOCS_DIR ?? 'dist/docs/browser');
let base = process.env.HYALO_DOCS_URL;
let server;
if (!base) {
  const index = await readFile(join(root, 'index.html'), 'utf8');
  const prefix = (index.match(/<base\s+href="([^"]+)"/i)?.[1] ?? '/').replace(/\/$/, '');
  const types = {
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.html': 'text/html',
    '.json': 'application/json',
    '.svg': 'image/svg+xml',
    '.woff2': 'font/woff2',
  };
  server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const pathname =
      prefix && url.pathname.startsWith(prefix + '/')
        ? url.pathname.slice(prefix.length)
        : url.pathname;
    const path = resolve(root, '.' + pathname);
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
  base = `http://127.0.0.1:${server.address().port}${prefix}/`;
}
const parsed = new URL(base.endsWith('/') ? base : base + '/');
assert.ok(
  ['127.0.0.1', 'localhost', '[::1]'].includes(parsed.hostname),
  'Use a loopback docs URL.',
);
const result = [];
const ring = (o) => o && o.style !== 'none' && Number.parseFloat(o.width) >= 2;

async function navigate(page, slug) {
  await page.goto(new URL('components/' + slug, parsed).href, { waitUntil: 'domcontentloaded' });
  await page.locator('docs-page').waitFor();
}
async function tabTo(page, control) {
  await control.waitFor({ state: 'visible' });
  await control.evaluate((target) => {
    const marker = document.createElement('span');
    marker.dataset.focusProbe = '';
    marker.tabIndex = -1;
    target.before(marker);
    marker.focus();
  });
  await page.keyboard.press('Tab');
  assert.equal(await control.evaluate((target) => document.activeElement === target), true);
  await page.locator('[data-focus-probe]').evaluate((node) => node.remove());
}
async function snapshot(control) {
  return control.evaluate((target) => {
    const style = (node) => {
      if (!node) return null;
      const s = getComputedStyle(node);
      return {
        style: s.outlineStyle,
        width: s.outlineWidth,
        color: s.outlineColor,
        shadow: s.boxShadow,
      };
    };
    return {
      native: target.matches(':focus-visible'),
      control: style(target),
      field: style(target.closest('.hy-field__box')),
      host: style(target.closest('.hy-select--standalone')),
    };
  });
}
async function wrapped(page, control, label) {
  await tabTo(page, control);
  const state = await snapshot(control);
  assert.ok(state.native, label + ': keyboard focus visible');
  assert.ok(ring(state.field), label + ': rounded field ring missing');
  assert.equal(state.control.style, 'none', label + ': competing inner focus outline');
  result.push({ label, ...state });
}

// CSS-only standalone fixture: identical DOM and Angular scoping attributes from
// the real demo, but detached from HyField to test the library's standalone styles.
async function standaloneCopy(control, kind) {
  await control.evaluate((target, kind) => {
    const clone = (kind === 'select' ? target.closest('hy-select') : target).cloneNode(true);
    clone.removeAttribute('id');
    clone.removeAttribute('aria-describedby');
    clone.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
    if (kind === 'select') clone.classList.add('hy-select--standalone');
    clone.setAttribute('data-standalone-probe', '');
    clone.style.cssText = 'display:flex;position:relative;width:240px;min-height:44px;margin:12px;';
    document.querySelector('docs-page').append(clone);
  }, kind);
}
async function panelState(panel) {
  return panel.evaluate((node) => {
    const s = getComputedStyle(node);
    return {
      blur: s.backdropFilter,
      background: s.backgroundColor,
      image: s.backgroundImage,
      fill: s.getPropertyValue('--_fill'),
      shadow: s.boxShadow,
    };
  });
}

let browser;
try {
  browser = await chromium.launch({ channel: process.env.HYALO_CHROMIUM_CHANNEL ?? 'chrome' });
  const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
  await navigate(page, 'text-field');
  await wrapped(page, page.locator('hy-field input.hy-input:enabled').first(), 'native input');
  await wrapped(
    page,
    page.locator('hy-field textarea.hy-input:enabled').first(),
    'native textarea',
  );
  await wrapped(
    page,
    page.locator('hy-field[data-invalid] input.hy-input:enabled').first(),
    'invalid input',
  );
  await standaloneCopy(page.locator('hy-field input.hy-input:enabled').first(), 'input');
  const native = page.locator('input[data-standalone-probe]');
  await tabTo(page, native);
  assert.ok(ring((await snapshot(native)).control), 'standalone native input lost its ring');
  await page.emulateMedia({ forcedColors: 'active' });
  await wrapped(
    page,
    page.locator('hy-field input.hy-input:enabled').first(),
    'forced-colors field',
  );
  await tabTo(page, native);
  assert.ok(ring((await snapshot(native)).control), 'forced-colors standalone input lost its ring');
  await page.emulateMedia({ forcedColors: 'none' });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    document.documentElement.dir = 'rtl';
  });
  await wrapped(page, page.locator('hy-field input.hy-input:enabled').first(), 'mobile RTL native');
  await navigate(page, 'number-input');
  const number = page.locator('hy-number-input input:enabled').first();
  await tabTo(page, number);
  const composite = await snapshot(number);
  assert.ok(ring(composite.control), 'numeric composite must own its focus outline');
  assert.equal(composite.field.style, 'none', 'numeric composite got an enclosing outline');
  result.push({ label: 'numeric composite', ...composite });

  await page.setViewportSize({ width: 1366, height: 900 });
  await navigate(page, 'select');
  const custom = page.locator('hy-field .hy-select__trigger:visible:enabled').first();
  await wrapped(page, custom, 'custom Select');
  const nativeSelect = page.locator('hy-field .hy-select__native:visible:enabled').first();
  await wrapped(page, nativeSelect, 'native Select');

  for (const [source, selector] of [
    [custom, '.hy-select__trigger'],
    [nativeSelect, '.hy-select__native'],
  ]) {
    await standaloneCopy(source, 'select');
    const host = page.locator('hy-select[data-standalone-probe]');
    const control = host.locator(selector);
    await tabTo(page, control);
    const state = await snapshot(control);
    assert.ok(ring(state.host), 'standalone Select host lost keyboard focus ring');
    assert.equal(state.control.style, 'none', 'standalone Select drew two focus outlines');
    result.push({ label: 'standalone ' + selector, ...state });
    await host.evaluate((node) => node.remove());
  }

  await custom.click();
  const panel = page.locator('.hy-select__panel:visible').first();
  await panel.waitFor();
  await page.evaluate(() => {
    document.documentElement.dataset.hyTheme = 'dark';
    document.documentElement.dataset.hyFidelity = 'high';
    delete document.documentElement.dataset.hySurface;
  });
  // Check the final blur, not a transient starting-style interpolation.
  await panel.evaluate(async (node) => {
    await Promise.allSettled(node.getAnimations().map((animation) => animation.finished));
  });
  const glass = await panelState(panel);
  const blur = Number(glass.blur.match(/blur\(([\d.]+)px\)/)?.[1]);
  assert.ok(
    Number.isFinite(blur) && blur > 0 && blur <= 12,
    'standard dropdown must have bounded blur',
  );
  assert.ok(glass.shadow.includes('inset'), 'dropdown lost its shared reflective edge');
  assert.ok(
    glass.fill.includes('94%') && glass.fill.includes('86%'),
    'surface must be readable in dark mode',
  );
  await page.evaluate(() => {
    document.documentElement.dataset.hyFidelity = 'low';
  });
  const low = await panelState(panel);
  assert.equal(low.blur, 'none');
  assert.equal(low.image, 'none');
  assert.match(low.background, /^rgb\(/, 'low fidelity fallback must be opaque');
  await page.evaluate(() => {
    document.documentElement.dataset.hyFidelity = 'high';
  });
  await page.emulateMedia({ contrast: 'more' });
  const contrast = await panelState(panel);
  assert.equal(contrast.blur, 'none');
  assert.equal(contrast.image, 'none');
  await page.emulateMedia({ contrast: 'no-preference', forcedColors: 'active' });
  const forced = await panelState(panel);
  assert.equal(forced.blur, 'none');
  assert.equal(forced.image, 'none');
  result.push({ label: 'Select glass', glass, low, contrast, forced });
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  assert.equal(await custom.evaluate((node) => node === document.activeElement), true);
  await page.emulateMedia({ forcedColors: 'none', reducedMotion: 'reduce' });

  await navigate(page, 'button');
  const save = page.getByRole('button', { name: 'Save changes', exact: true });
  await save.waitFor();
  const width = await save.evaluate((node) => node.getBoundingClientRect().width);
  await save.click();
  const spinner = save.locator('.hy-button__default-spinner');
  await spinner.waitFor();
  const busy = await save.evaluate((node) => ({
    busy: node.getAttribute('aria-busy'),
    width: node.getBoundingClientRect().width,
    labelVisibility: getComputedStyle(node.querySelector('.hy-button__label')).visibility,
    animation: getComputedStyle(node.querySelector('.hy-button__default-spinner')).animationName,
    track: !!node.querySelector('.hy-button__spinner-track'),
    decoration: node.querySelector('.hy-button__spinner').getAttribute('aria-hidden'),
  }));
  assert.equal(busy.busy, 'true');
  assert.ok(Math.abs(width - busy.width) < 1, 'loading changed button width');
  assert.notEqual(busy.labelVisibility, 'hidden');
  assert.equal(busy.animation, 'none', 'OS reduced motion must stop the default spinner');
  assert.ok(busy.track && busy.decoration === 'true');
  assert.equal(await save.count(), 1, 'accessible name lost while loading');
  result.push({ label: 'loading button', ...busy });
  await spinner.waitFor({ state: 'detached' });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await save.click();
  await spinner.waitFor();
  await page.evaluate(() => {
    document.documentElement.dataset.hyMotion = 'reduced';
  });
  assert.equal(await spinner.evaluate((node) => getComputedStyle(node).animationName), 'none');
  result.push({ label: 'application reduced motion', animation: 'none' });
  console.log(JSON.stringify({ browser: browser.version(), result }, null, 2));
} finally {
  await browser?.close();
  if (server) await new Promise((done) => server.close(done));
}

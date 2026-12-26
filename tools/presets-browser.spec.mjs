import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { test } from 'node:test';

const tools = process.env.HYALO_BROWSER_TOOLS;
assert.ok(tools, 'Set HYALO_BROWSER_TOOLS to a directory containing Playwright');
const require = createRequire(join(tools, 'package.json'));
const { chromium } = require('playwright');
const { expect } = require('playwright/test');
const origin = process.env.HYALO_BASE_URL ?? 'http://127.0.0.1:4271';

async function navigate(page, url) {
  const failed = [];
  const onFailed = (request) => {
    if (['script', 'stylesheet'].includes(request.resourceType()))
      failed.push(request.url() + ': ' + request.failure()?.errorText);
  };
  const onResponse = (response) => {
    if (
      response.status() >= 400 &&
      ['script', 'stylesheet'].includes(response.request().resourceType())
    )
      failed.push(response.url() + ': HTTP ' + response.status());
  };
  page.on('requestfailed', onFailed);
  page.on('response', onResponse);
  try {
    await page.goto(url, { waitUntil: 'networkidle' });
    assert.deepEqual(
      failed,
      [],
      'Docs assets failed to load; check the deployment or loopback server.',
    );
  } finally {
    page.off('requestfailed', onFailed);
    page.off('response', onResponse);
  }
}

test('solid surface and compact spacing are independent in the workspace and preserve control sizes', async () => {
  const browser = await chromium.launch({
    channel: process.env.HYALO_CHROMIUM_CHANNEL ?? 'chromium',
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 950 },
      forcedColors: 'none',
      contrast: 'no-preference',
    });
    // The test compares surface and density independently, not machine detection.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'deviceMemory', { configurable: true, value: 8 });
      Object.defineProperty(navigator, 'hardwareConcurrency', { configurable: true, value: 8 });
    });
    await navigate(page, origin + '/blocks/workspace/');
    const workspace = page.getByRole('region', { name: 'Review workspace' });
    await expect(workspace).toBeVisible();
    // In a prerendered page, buttons exist before hydration attaches the handlers.
    // Wait for Angular's SSR hydration annotations to be consumed in this preview.
    await expect(workspace.locator('[ngh]')).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('data-hy-fidelity', 'high');
    const solid = workspace.getByRole('checkbox', { name: 'Solid surfaces' });
    const compact = workspace.getByRole('checkbox', { name: 'Compact spacing' });
    const toolbar = workspace.locator('.workspace-toolbar');
    const field = workspace.locator('hy-field');
    const input = workspace.getByRole('textbox', { name: 'Review note' });
    const row = workspace.getByRole('button', { name: 'Access review' });
    const rowHeight = await row.evaluate((element) => element.getBoundingClientRect().height);
    const inputHeight = await input.evaluate((element) => element.getBoundingClientRect().height);
    const fieldGap = await field.evaluate((element) => getComputedStyle(element).gap);
    await expect(toolbar).not.toHaveCSS('backdrop-filter', 'none');
    const frosted = await toolbar.evaluate((element) => getComputedStyle(element).backdropFilter);
    assert.notEqual(frosted, 'none');
    await expect(solid).not.toBeChecked();
    await expect(compact).not.toBeChecked();

    await solid.check();
    await expect(toolbar).toHaveCSS('backdrop-filter', 'none');
    await expect(field).toHaveCSS('gap', fieldGap);
    await compact.check();
    await expect(field).not.toHaveCSS('gap', fieldGap);
    await expect(toolbar).toHaveCSS('backdrop-filter', 'none');
    await solid.uncheck();
    await expect(toolbar).toHaveCSS('backdrop-filter', frosted);
    await expect(field).not.toHaveCSS('gap', fieldGap);
    assert.equal(
      await row.evaluate((element) => element.getBoundingClientRect().height),
      rowHeight,
    );
    assert.equal(
      await input.evaluate((element) => element.getBoundingClientRect().height),
      inputHeight,
    );

    await page.evaluate(() => {
      document.documentElement.dir = 'rtl';
    });
    await page.emulateMedia({ forcedColors: 'active' });
    await input.focus();
    await expect(field.locator('.hy-field__box')).toHaveCSS('outline-style', 'solid');

    await navigate(page, origin + '/components/data-grid/');
    const grid = page.locator('hy-data-grid').first();
    await expect(grid).toBeVisible();
    await expect(grid.locator('[ngh]')).toHaveCount(0);
    const cell = grid.getByRole('gridcell').first();
    const padding = await cell.evaluate((element) => getComputedStyle(element).paddingInlineStart);
    const height = await cell.evaluate((element) => element.getBoundingClientRect().height);
    await grid.evaluate((element) => {
      element.setAttribute('data-hy-surface', 'solid');
      element.setAttribute('data-hy-density', 'compact');
    });
    await expect(cell).not.toHaveCSS('padding-inline-start', padding);
    await expect(cell).toHaveCSS('backdrop-filter', 'none');
    assert.equal(await cell.evaluate((element) => element.getBoundingClientRect().height), height);
  } finally {
    await browser.close();
  }
});

test('a saved visual mode on a slow network loads its stylesheet once', async () => {
  const browser = await chromium.launch({
    channel: process.env.HYALO_CHROMIUM_CHANNEL ?? 'chromium',
  });
  try {
    const page = await browser.newPage();
    await page.addInitScript(() => localStorage.setItem('hy-mode', 'inkplate'));
    let requests = 0;
    await page.route('**/mode-inkplate*.css', async (route) => {
      requests++;
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await navigate(page, origin + '/components/tab-bar/');
    const root = page.locator('html');
    await expect(root).toHaveAttribute('data-hy-mode', 'inkplate');
    await expect(page.locator('link[href*="mode-inkplate"]')).toHaveCount(1);
    await expect(root).toHaveCSS('--hy-radius-m', '2px');
    assert.equal(requests, 1);
  } finally {
    await browser.close();
  }
});

test('the Broadsheet tab indicator slides, except with reduced motion', async () => {
  const browser = await chromium.launch({
    channel: process.env.HYALO_CHROMIUM_CHANNEL ?? 'chromium',
  });
  try {
    for (const setting of ['full', 'system', 'data-hy-motion']) {
      const page = await browser.newPage({
        reducedMotion: setting === 'system' ? 'reduce' : 'no-preference',
      });
      await page.addInitScript(() => localStorage.setItem('hy-mode', 'broadsheet'));
      await navigate(page, origin + '/components/tab-bar/');
      const indicator = page.locator('hy-tab-bar .active-indicator:not([hidden])').first();
      await expect(indicator).toBeVisible();
      await expect(page.locator('docs-page [ngh]')).toHaveCount(0);
      // The rule under the tab proves that the mode's stylesheet is on the page.
      await expect(indicator).toHaveCSS('border-bottom-width', '2px');
      if (setting === 'data-hy-motion')
        await page.evaluate(() =>
          document.documentElement.setAttribute('data-hy-motion', 'reduced'),
        );
      // The first placement never slides, so pick another tab before reading the transition.
      await page.locator('hy-tab-bar').first().locator('a:not([aria-current])').first().click();
      if (setting === 'full') {
        await expect.poll(() => indicator.evaluate((element) => element.style.transition)).toBe('');
        await expect(indicator).toHaveCSS('transition-property', 'translate');
        await expect(indicator).not.toHaveCSS('transition-duration', '0s');
      } else {
        // The component also turns the slide off inline, and HyMotion mirrors the system setting
        // to data-hy-motion. Each stylesheet rule has to work on its own, as it does before boot.
        if (setting === 'system')
          await page.evaluate(() => document.documentElement.removeAttribute('data-hy-motion'));
        await indicator.evaluate((element) => element.style.removeProperty('transition'));
        await expect(indicator).toHaveCSS('transition-property', 'none');
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
});

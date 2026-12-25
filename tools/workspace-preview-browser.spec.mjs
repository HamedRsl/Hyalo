import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const tools = process.env.HYALO_BROWSER_TOOLS;
assert.ok(tools, 'Set HYALO_BROWSER_TOOLS to a directory containing Playwright');
const require = createRequire(join(tools, 'package.json'));
const { chromium } = require('playwright');
const { expect } = require('playwright/test');
const base = process.env.HYALO_BASE_URL ?? 'http://127.0.0.1:4271';

async function navigate(page, url) {
  // PWA and WebView2 windows may already be navigating to this URL. Let the
  // initial load finish before measuring a fresh navigation: otherwise the
  // second navigation can abort a legitimate in-flight chunk from the first.
  if (page.url() === url) await page.waitForLoadState('networkidle');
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

const url = base + '/blocks/workspace/';

async function exerciseWorkspace(page, desktop = true) {
  await navigate(page, url);
  const workspace = page.getByRole('region', { name: 'Review workspace' });
  await expect(workspace).toBeVisible();
  // Prerendered controls may already be visible but still lack client handlers.
  // Wait for hydration annotations to be consumed before keyboard interactions.
  await expect(workspace.locator('[ngh]')).toHaveCount(0);
  const commands = workspace.getByRole('button', { name: 'Commands', exact: true });
  if (!desktop) await expect(workspace.locator('.workspace-narrow')).toBeVisible();
  const row = workspace.getByRole('button', { name: 'Retention policy', exact: true });
  await row.focus();
  await row.press('Enter');
  await expect(page.locator('[data-review="retention"]')).toHaveAttribute('aria-current', 'true');

  const detail = desktop ? workspace : page.getByRole('dialog', { name: 'Review details' });
  await expect(detail.getByRole('heading', { name: 'Retention policy' })).toBeVisible();
  await detail.getByRole('textbox', { name: 'Review note' }).fill('Keep for 30 days');
  await detail.getByRole('tab', { name: 'Summary' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(detail.getByRole('tab', { name: 'Activity' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.keyboard.press('ArrowLeft');

  if (!desktop) {
    await page.keyboard.press('Escape');
    await expect(detail).toHaveCount(0);
    await expect(row).toBeFocused();
    await row.press('Enter');
    await expect(detail.getByRole('textbox', { name: 'Review note' })).toHaveValue(
      'Keep for 30 days',
    );
    await page.keyboard.press('Escape');
    await expect(detail).toHaveCount(0);
    return;
  }

  const separator = workspace.getByRole('separator');
  const start = Number(await separator.getAttribute('aria-valuenow'));
  await separator.press('ArrowRight');
  await expect(separator).toHaveAttribute('aria-valuenow', String(start + 2));
  const box = await separator.boundingBox();
  assert.ok(box);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2);
  await page.mouse.up();
  await expect
    .poll(async () => Number(await separator.getAttribute('aria-valuenow')))
    .toBeGreaterThan(start + 2);

  const actions = workspace.getByRole('button', { name: 'Review actions' });
  await actions.press('Shift+F10');
  await page.getByRole('menuitem', { name: /Toggle review flag/ }).press('Enter');
  await expect(workspace.getByText('Flagged for follow-up')).toBeVisible();

  await commands.click();
  const palette = page.getByRole('dialog', { name: 'Workspace commands' });
  await palette.getByRole('combobox').fill('Toggle review flag');
  await palette.getByRole('option', { name: /Toggle review flag/ }).click();
  await expect(palette).toHaveCount(0);
  await expect(workspace.getByText('Ready for review')).toBeVisible();
  await expect(commands).toBeFocused();
  await page.keyboard.press('Control+Shift+7');
  await expect(workspace.getByText('Flagged for follow-up')).toBeVisible();
}

test('browser tab and narrow touch viewport use the same workspace', async () => {
  const browser = await chromium.launch({
    channel: process.env.HYALO_CHROMIUM_CHANNEL ?? 'chromium',
  });
  try {
    const desktop = await browser.newPage({
      viewport: { width: 1440, height: 950 },
      reducedMotion: 'reduce',
    });
    await exerciseWorkspace(desktop);
    await desktop.evaluate(() => {
      document.documentElement.dir = 'rtl';
    });
    const separator = desktop.locator('.workspace').getByRole('separator');
    const at = Number(await separator.getAttribute('aria-valuenow'));
    await separator.press('ArrowLeft');
    await expect
      .poll(async () => Number(await separator.getAttribute('aria-valuenow')))
      .toBeGreaterThan(at);
    await desktop.setViewportSize({ width: 390, height: 800 });
    await expect(
      desktop.locator('.workspace').getByRole('button', { name: 'Retention policy' }),
    ).toBeFocused();
    const touch = await browser.newPage({
      viewport: { width: 390, height: 800 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    await exerciseWorkspace(touch, false);
    assert.ok(await touch.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  } finally {
    await browser.close();
  }
});

test('emulated touch drags a partial sheet, recovers after cancel, then scrolls at full height', async () => {
  const browser = await chromium.launch({
    channel: process.env.HYALO_CHROMIUM_CHANNEL ?? 'chromium',
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 610 },
      isMobile: true,
      hasTouch: true,
      reducedMotion: 'reduce',
    });
    await navigate(page, base + '/components/bottom-sheet/');
    const sheetButton = page.getByRole('button', { name: 'Open sheet' });
    await expect(sheetButton).toBeVisible();
    await expect(sheetButton).not.toHaveAttribute('ngh', /.+/);
    await sheetButton.tap();
    const panel = page.locator('.cdk-dialog-container');
    const body = panel.locator('.body');
    const cdp = await page.context().newCDPSession(page);
    async function swipe(distance, finish = 'touchEnd') {
      const box = await body.boundingBox();
      assert.ok(box);
      const x = Math.round(box.x + 35);
      const y = Math.round(Math.min(box.y + box.height - 16, 590));
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (const fraction of [0.15, 0.35, 0.55, 0.75, 1]) {
        await cdp.send('Input.dispatchTouchEvent', {
          type: 'touchMove',
          touchPoints: [{ x, y: Math.round(y - distance * fraction) }],
        });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: finish, touchPoints: [] });
    }
    await expect(panel).toHaveClass(/hy-sheet-driven/);
    await expect(body).toHaveClass(/body-drag/);
    await panel.evaluate(async (element) => {
      await Promise.all(
        element.getAnimations().map((animation) => animation.finished.catch(() => {})),
      );
    });
    await swipe(90, 'touchCancel');
    await expect(panel).not.toHaveAttribute('data-dragging');
    await expect(body).toHaveClass(/body-drag/);
    await swipe(360);
    await expect(body).not.toHaveClass(/body-drag/);
    await expect(panel.getByRole('button', { name: 'Resize sheet' })).toHaveText('100%');
    await swipe(185);
    await expect.poll(() => body.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
  } finally {
    await browser.close();
  }
});

test(
  'installed Chrome desktop PWA opens a standalone window and runs the workspace',
  { skip: !process.env.HYALO_WORKSPACE_PWA },
  async () => {
    const profile = await mkdtemp(join(tmpdir(), 'hyalo-workspace-pwa-'));
    const context = await chromium.launchPersistentContext(profile, {
      channel: 'chrome',
      headless: false,
      viewport: null,
      args: ['--window-size=1440,950'],
    });
    const tab = context.pages()[0];
    const session = await context.newCDPSession(tab);
    const manifestId = url;
    let installed = false;
    try {
      await tab.goto(url, { waitUntil: 'networkidle' });
      await expect(tab.locator('link[rel="manifest"]')).toHaveCount(1);
      await expect
        .poll(() => session.send('Page.getInstallabilityErrors'))
        .toEqual({ installabilityErrors: [] });
      await session.send('PWA.install', { manifestId, installUrlOrBundleUrl: url });
      installed = true;
      await session.send('PWA.changeAppUserSettings', { manifestId, displayMode: 'standalone' });
      const [app] = await Promise.all([
        context.waitForEvent('page'),
        session.send('PWA.launch', { manifestId }),
      ]);
      await app.waitForLoadState('domcontentloaded');
      assert.equal(
        await app.evaluate(() => matchMedia('(display-mode: standalone)').matches),
        true,
      );
      console.log('Installed standalone PWA', await app.evaluate(() => navigator.userAgent));
      await exerciseWorkspace(app);
    } finally {
      if (installed) await session.send('PWA.uninstall', { manifestId });
      await context.close();
    }
  },
);

test(
  'real Tauri WebView2 host runs the workspace',
  { skip: !process.env.HYALO_WORKSPACE_TAURI_CDP },
  async () => {
    const browser = await chromium.connectOverCDP(process.env.HYALO_WORKSPACE_TAURI_CDP);
    try {
      const page = browser
        .contexts()
        .flatMap((context) => context.pages())
        .find((page) => new URL(page.url()).origin === new URL(url).origin);
      assert.ok(page, 'Open the workspace in the Tauri WebView2 window first');
      console.log('Tauri WebView2', await page.evaluate(() => navigator.userAgent));
      await exerciseWorkspace(page);
    } finally {
      await browser.close();
    }
  },
);

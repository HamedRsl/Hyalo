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
for (const direction of ['ltr', 'rtl']) {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    test(`select and popover follow actual collision placement: ${direction}, ${reducedMotion}`, async () => {
      const browser = await chromium.launch({
        channel: process.env.HYALO_CHROMIUM_CHANNEL ?? 'chromium',
      });
      try {
        const page = await browser.newPage({
          viewport: { width: 1100, height: 800 },
          reducedMotion,
        });
        async function open(path, triggerSelector, panelSelector) {
          await page.goto(origin + path, { waitUntil: 'networkidle' });
          // SSR controls are visible before Angular has connected their handlers.
          // Wait for the navigation and page hydration annotations to be consumed.
          await expect(page.locator('docs-root')).toBeVisible();
          await expect(page.locator('docs-page [ngh]')).toHaveCount(0);
          await expect(page.getByRole('button', { name: 'Display settings' })).not.toHaveAttribute(
            'ngh',
            /.+/,
          );
          if (direction === 'rtl') {
            await page.getByRole('button', { name: 'Display settings' }).click();
            await page
              .locator('hy-segmented[aria-label="Direction"] label', { hasText: 'RTL' })
              .click();
            await page.keyboard.press('Escape');
          }
          const trigger = page.locator(triggerSelector).first();
          await trigger.evaluate((node) =>
            Object.assign(node.style, {
              position: 'fixed',
              inset: 'auto',
              bottom: '14px',
              left: '50%',
              zIndex: '900',
              width: '160px',
              height: '48px',
            }),
          );
          await trigger.click();
          await expect(trigger).toHaveAttribute('aria-expanded', 'true');
          const panel = page.locator(panelSelector).first();
          await expect(panel).toHaveAttribute('data-state', 'open');
          await expect(panel).toHaveAttribute('data-hy-anchor-edge', 'bottom');
          await expect
            .poll(() => panel.evaluate((node) => node.style.transformOrigin))
            .toMatch(/bottom$/);
          if (reducedMotion === 'reduce') {
            await expect(panel).toHaveCSS('translate', /^0px(?: 0px)?$/);
          }
          await page.keyboard.press('Escape');
          await expect(trigger).toHaveAttribute('aria-expanded', 'false');
          await expect(trigger).toBeFocused();
          // Re-open before the exit timeout; a queued timer must not detach the new panel.
          await trigger.click();
          await expect(panel).toHaveAttribute('data-state', 'open');
          await page.keyboard.press('Escape');
          await expect(panel).toHaveCount(0);
        }
        await open('/components/select/', 'hy-select .hy-select__trigger', '.hy-select__panel');
        await open(
          '/components/tooltip-popover/',
          'button[aria-haspopup="dialog"]:has-text("Share")',
          '.hy-popover',
        );
      } finally {
        await browser.close();
      }
    });
  }
}
for (const reducedMotion of ['no-preference', 'reduce']) {
  test(`a gauge clipped by its scroll container fills only when scrolled into view: ${reducedMotion}`, async () => {
    const browser = await chromium.launch({
      channel: process.env.HYALO_CHROMIUM_CHANNEL ?? 'chromium',
    });
    try {
      const page = await browser.newPage({
        viewport: { width: 1100, height: 800 },
        reducedMotion,
      });
      // A carousel of two gauges. The second one is inside the window and touches the clip edge.
      await page.addInitScript(() => {
        const style = document.createElement('style');
        style.textContent = `
          .demo-row:has(hy-gauge) {
            display: flex !important; flex-wrap: nowrap !important; gap: 0 !important;
            inline-size: 200px !important; overflow-x: auto !important;
          }
          .demo-row > hy-gauge { flex: 0 0 200px !important; inline-size: 200px !important; }`;
        document.addEventListener('DOMContentLoaded', () => document.head.append(style));
      });
      await page.goto(origin + '/components/gauge/', { waitUntil: 'networkidle' });
      const [first, second] = [0, 1].map((index) =>
        page.locator('.demo-row > hy-gauge').nth(index),
      );
      await expect(first).toHaveAttribute('data-view', 'entered');
      await expect(second).toHaveAttribute('data-view', 'waiting');
      const box = await second.boundingBox();
      assert.ok(
        box && box.x < 1100 && box.y < 800,
        'The clipped gauge should be inside the window',
      );
      const fill = second.locator('.fill');
      await expect(fill).toHaveCSS('animation-name', 'none');

      await second.evaluate((node) => {
        node.parentElement.scrollLeft = 150;
      });
      await expect(second).toHaveAttribute('data-view', 'entered');
      await expect(fill).not.toHaveCSS('animation-name', 'none');
      const duration = await fill.evaluate((node) =>
        Number.parseFloat(getComputedStyle(node).animationDuration),
      );
      if (reducedMotion === 'reduce')
        assert.ok(duration < 0.02, `Expected no visible motion, got ${duration}s`);
      else assert.ok(duration > 0.1, `Expected a visible fill, got ${duration}s`);
    } finally {
      await browser.close();
    }
  });
}
const collapsed = {
  'zero width': 'inline-size: 0 !important; block-size: 100px !important;',
  'zero height': 'inline-size: 200px !important; block-size: 0 !important;',
  'zero scale': 'transform: scale(0) !important;',
};
for (const reducedMotion of ['no-preference', 'reduce']) {
  for (const [name, declarations] of Object.entries(collapsed)) {
    test(`a gauge that starts at ${name} shows its reading after it expands in place: ${reducedMotion}`, async () => {
      const browser = await chromium.launch({
        channel: process.env.HYALO_CHROMIUM_CHANNEL ?? 'chromium',
      });
      try {
        const page = await browser.newPage({
          viewport: { width: 1100, height: 800 },
          reducedMotion,
        });
        await page.addInitScript((css) => {
          const style = document.createElement('style');
          style.textContent = `html:not([data-expanded]) .demo-row > hy-gauge { ${css} }`;
          document.addEventListener('DOMContentLoaded', () => document.head.append(style));
        }, declarations);
        await page.goto(origin + '/components/gauge/', { waitUntil: 'networkidle' });
        const gauge = page.locator('.demo-row > hy-gauge').first();
        const box = () => gauge.evaluate((node) => node.getBoundingClientRect().toJSON());
        const before = await box();
        assert.ok(before.width * before.height === 0, 'The gauge should start collapsed');
        assert.ok(before.top >= 0 && before.top < 700, 'The gauge should be inside the window');
        // A transform keeps the layout size and never triggers a resize, so that gauge does not wait.
        if (name !== 'zero scale') await expect(gauge).toHaveAttribute('data-view', 'waiting');

        await page.evaluate(() => (document.documentElement.dataset.expanded = ''));
        await expect(gauge).toHaveAttribute('data-view', 'entered');
        const after = await box();
        assert.ok(after.width > 0 && after.height > 0, 'The gauge should be expanded');
        const { offset, target } = await gauge.locator('.fill').evaluate(async (node) => {
          await Promise.all(node.getAnimations().map((animation) => animation.finished));
          const style = getComputedStyle(node);
          return {
            offset: Number.parseFloat(style.strokeDashoffset),
            target: Number.parseFloat(style.getPropertyValue('--_offset')),
          };
        });
        assert.ok(target < 100, 'The example should have a reading');
        assert.ok(Math.abs(offset - target) < 0.5, `Expected offset ${target}, got ${offset}`);
      } finally {
        await browser.close();
      }
    });
  }
}

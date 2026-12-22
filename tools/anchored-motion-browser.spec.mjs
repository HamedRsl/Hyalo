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

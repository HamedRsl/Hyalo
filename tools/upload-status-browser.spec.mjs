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

for (const [width, reducedMotion, filename] of [
  [1440, 'no-preference', 'report.txt'],
  [360, 'reduce', 'report.txt'],
  [320, 'reduce', 'attachment-' + 'longfilename'.repeat(8) + '.txt'],
]) {
  test(
    'upload activity keeps the same controls at ' + width + ' with motion ' + reducedMotion,
    async () => {
      const browser = await chromium.launch({ channel: 'chromium' });
      try {
        const page = await browser.newPage({ viewport: { width, height: 850 }, reducedMotion });
        await page.goto(origin + '/blocks/upload-status/', { waitUntil: 'networkidle' });
        const preview = page.locator('.upload-preview');
        const island = preview.locator('.upload-island');
        await expect(preview.locator('hy-file-upload')).not.toHaveAttribute('ngh');
        const before = await island.evaluate((node) => node.clientWidth);
        const checkViewport = async (phase) => {
          const widths = await page.evaluate(() => ({
            viewport: innerWidth,
            document: document.documentElement.scrollWidth,
          }));
          assert.ok(widths.document <= widths.viewport, `${phase}: ${JSON.stringify(widths)}`);
          const overflows = await preview.evaluate((node) =>
            Array.from(
              node.querySelectorAll(
                'hy-file-upload, .dropzone, .hy-upload-actions, .hy-upload-result, .upload-island',
              ),
            )
              .filter((el) => el.scrollWidth > el.clientWidth + 1)
              .map((el) => el.className || el.tagName),
          );
          assert.deepEqual(overflows, [], `${phase}: overflowing upload controls`);
        };
        await checkViewport('empty');
        await expect(preview.getByRole('button', { name: 'Ready for upload' })).toBeVisible();
        await preview.getByRole('checkbox', { name: 'Fail the next upload' }).check();
        await preview.locator('input[type=file]').setInputFiles({
          name: filename,
          mimeType: 'text/plain',
          buffer: Buffer.from('Review notes'),
        });
        await checkViewport('selected');
        await preview.getByRole('button', { name: 'Upload', exact: true }).press('Enter');
        await expect(
          preview.getByRole('progressbar', { name: 'Attachment upload progress' }),
        ).toBeVisible();
        if (width > 320) {
          await expect
            .poll(() => island.evaluate((node) => node.clientWidth))
            .toBeGreaterThan(before);
        }
        await expect(preview.getByRole('button', { name: 'Cancel upload' })).toBeVisible();
        await checkViewport('uploading');
        if (reducedMotion === 'reduce') await expect(island).toHaveCSS('transition-duration', '0s');
        const output = process.env.HYALO_BROWSER_OUTPUT;
        if (output)
          await preview.screenshot({ path: join(output, 'hyalo-upload-' + width + '.png') });
        await expect(preview.getByRole('button', { name: 'Upload failed' })).toBeVisible();
        await preview.getByRole('button', { name: 'Upload failed' }).press('Enter');
        const details = page.getByRole('dialog', { name: 'Upload details' });
        await expect(details).toBeVisible();
        await checkViewport('failure details');
        await details.getByRole('button', { name: 'Retry upload' }).press('Enter');
        await expect(preview.getByRole('button', { name: 'Upload complete' })).toBeVisible();
        await expect(details).toHaveCount(0);
        await checkViewport('complete');
      } finally {
        await browser.close();
      }
    },
  );
}

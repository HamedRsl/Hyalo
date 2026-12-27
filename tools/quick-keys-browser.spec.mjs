import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

const tools = process.env.HYALO_BROWSER_TOOLS;
assert.ok(tools, 'Set HYALO_BROWSER_TOOLS to a directory containing Playwright');
const require = createRequire(join(tools, 'package.json'));
const { chromium } = require('playwright');
const { expect } = require('playwright/test');
const origin = process.env.HYALO_BASE_URL ?? 'http://127.0.0.1:4271';

// Needs real key events: browsers run microtasks between the listeners of a real event, which
// scripted events in unit tests do not.
let browser;
before(async () => {
  browser = await chromium.launch({ channel: process.env.HYALO_CHROMIUM_CHANNEL ?? 'chromium' });
});
after(() => browser?.close());

const settle = (page) =>
  page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 30))),
  );
const inputText = (input) => input.inputValue();
const components = {
  select: {
    trigger: (page) => page.locator('docs-page .hy-select__trigger').first(),
    result: (page) => page.locator('docs-page .hy-select__trigger').first().innerText(),
  },
  combobox: {
    typed: 'a',
    trigger: (page) => page.locator('docs-page hy-combobox input').first(),
    result: (page) => inputText(page.locator('docs-page hy-combobox input').first()),
  },
  'multi-select': {
    typed: 'e',
    trigger: (page) => page.locator('docs-page hy-multi-select input').first(),
    result: async (page) =>
      (
        await page
          .locator('docs-page hy-multi-select')
          .first()
          .getByRole('button', { name: /^Remove/ })
          .evaluateAll((chips) => chips.map((chip) => chip.getAttribute('aria-label')))
      ).join(),
  },
  command: {
    typed: 'e',
    trigger: async (page) => {
      await page.getByRole('button', { name: 'Search workspace' }).first().click();
      return page.locator('hy-command-panel input');
    },
    result: (page) => page.locator('docs-page .demo-row [role="status"]').first().innerText(),
  },
};

/** Presses the keys in a fresh page and returns what was picked. */
async function pick(name, keys, fast) {
  const component = components[name];
  const page = await browser.newPage();
  try {
    await page.goto(`${origin}/components/${name}/`, { waitUntil: 'networkidle' });
    await expect(page.locator('docs-page [ngh]')).toHaveCount(0);
    const before = await component.result(page);
    const trigger = await component.trigger(page);
    await trigger.focus();
    if (name !== 'command') await page.keyboard.press('ArrowDown');
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('[role="option"]').first()).toBeVisible();
    await settle(page);
    if (fast) await Promise.all(keys.map((key) => page.keyboard.press(key)));
    else
      for (const key of keys) {
        await page.keyboard.press(key);
        await settle(page);
      }
    await expect.poll(() => component.result(page)).not.toBe(before);
    await settle(page);
    return await component.result(page);
  } finally {
    await page.close();
  }
}

for (const [name, { typed }] of Object.entries(components)) {
  const sequences = [
    ['ArrowDown', 'Enter'],
    ['ArrowDown', 'ArrowDown', 'Enter'],
    ...(typed ? [[typed, 'ArrowDown', 'Enter']] : []),
  ];
  for (const keys of sequences)
    test(`${name} picks the same option however fast the keys are: ${keys.join(', ')}`, async () => {
      const [slow, fast] = await Promise.all([pick(name, keys, false), pick(name, keys, true)]);
      assert.equal(fast, slow);
    });
}

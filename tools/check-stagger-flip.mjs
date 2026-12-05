import assert from 'node:assert/strict';

/** Verify the shipped layout directives with Chromium's real Web Animations implementation. */
export async function checkStaggerFlip(browser, base) {
  const page = await browser.newPage({
    reducedMotion: 'no-preference',
    viewport: { width: 1200, height: 900 },
  });
  page.setDefaultTimeout(10_000);
  let stage = 'initial setup';
  try {
    await page.addInitScript(() => {
      const animate = Element.prototype.animate;
      window.layoutEffects = [];
      Element.prototype.animate = function (...args) {
        const animation = animate.apply(this, args);
        const probe =
          this.dataset?.layoutProbe ?? (this.matches('docs-extensions .layout') ? 'flip' : null);
        if (probe) {
          animation.pause();
          animation.currentTime = 0;
          window.layoutEffects.push({ probe, animation });
        }
        return animation;
      };
    });
    await page.goto(base + '/motion-layout');
    await page.getByRole('button', { name: 'Display settings' }).click();
    await page.locator('hy-segmented[aria-label="Fidelity"] label', { hasText: 'High' }).click();
    await page.keyboard.press('Escape');
    await page.locator('docs-extensions .cards').scrollIntoViewIfNeeded();

    stage = 'delayed fade';
    await page.evaluate(() => {
      const cards = document.querySelector('docs-extensions .cards');
      for (const id of ['first', 'delayed']) {
        const child = document.createElement('span');
        child.dataset.layoutProbe = id;
        child.style.cssText = 'opacity: .6; transform: scale(1.2)';
        child.textContent = id;
        cards.append(child);
      }
    });
    await page.waitForFunction(
      () => window.layoutEffects.filter(({ probe }) => probe === 'delayed').length === 2,
    );
    const fade = await page.evaluate(() => {
      const child = document.querySelector('[data-layout-probe="delayed"]');
      const animations = window.layoutEffects
        .filter(({ probe }) => probe === 'delayed')
        .map(({ animation }) => animation);
      const timing = animations[0].effect.getTiming();
      const style = getComputedStyle(child);
      const delayed = Number(style.opacity);
      const delayedScale = new DOMMatrixReadOnly(style.transform).a;
      const delayedOffset = new DOMMatrixReadOnly(style.transform).f;
      animations.forEach(
        (animation) => (animation.currentTime = timing.delay + timing.duration / 2),
      );
      const halfway = Number(style.opacity);
      animations.forEach((animation) => animation.finish());
      return {
        delay: timing.delay,
        delayed,
        delayedScale,
        delayedOffset,
        halfway,
        finished: Number(style.opacity),
      };
    });
    assert.equal(fade.delay, 50, 'second card has the configured stagger delay');
    assert.equal(fade.delayed, 0, 'delay holds the real opacity at zero');
    assert.ok(fade.halfway > 0 && fade.halfway < 0.6, 'the element genuinely fades');
    assert.equal(fade.finished, 0.6, 'the existing opacity remains after the effect');
    assert.ok(
      Math.abs(fade.delayedScale - 1.2) < 0.001 && fade.delayedOffset > 0,
      'additive movement preserves the existing scale',
    );

    stage = 'stagger re-entry';
    const cards = page.locator('docs-extensions .cards');
    await cards.evaluate((element) => {
      element.style.display = 'none';
    });
    await page.waitForFunction(() =>
      window.layoutEffects
        .filter(({ probe }) => probe === 'first')
        .every(({ animation }) => animation.playState === 'idle'),
    );
    await cards.evaluate((element) => {
      element.style.removeProperty('display');
      const newChild = document.createElement('span');
      newChild.dataset.layoutProbe = 'reentry';
      newChild.textContent = 'New child';
      element.append(newChild);
    });
    await page.waitForFunction(
      () => window.layoutEffects.filter(({ probe }) => probe === 'reentry').length === 2,
    );
    assert.equal(
      await page.evaluate(
        () => window.layoutEffects.filter(({ probe }) => probe === 'first').length,
      ),
      2,
      'existing identities do not replay on fast re-entry',
    );

    stage = 'FLIP interruption';
    const flip = page.locator('docs-extensions .layout');
    const toggle = page.getByRole('button', { name: 'Change layout' });
    await toggle.focus();
    await toggle.press('Enter');
    await page.waitForFunction(
      () => window.layoutEffects.filter(({ probe }) => probe === 'flip').length === 1,
    );
    const interruptedWidth = await flip.evaluate((element) => {
      const first = window.layoutEffects.find(({ probe }) => probe === 'flip').animation;
      first.currentTime = first.effect.getTiming().duration / 2;
      const width = element.getBoundingClientRect().width;
      element.querySelector('button').click();
      return width;
    });
    await page.waitForFunction(
      () => window.layoutEffects.filter(({ probe }) => probe === 'flip').length === 2,
    );
    const interruption = await flip.evaluate((element) => ({
      oldState: window.layoutEffects.find(({ probe }) => probe === 'flip').animation.playState,
      width: element.getBoundingClientRect().width,
      focused: element.querySelector('button') === document.activeElement,
    }));
    assert.equal(interruption.oldState, 'idle', 'starting a new FLIP cancels its predecessor');
    assert.ok(
      Math.abs(interruption.width - interruptedWidth) < 1,
      'interruption starts from the displayed width',
    );
    assert.equal(interruption.focused, true, 'FLIP leaves focus with the caller');

    stage = 'reduced-motion cancellation';
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForFunction(() => document.documentElement.dataset.hyMotion === 'reduced');
    await page.waitForFunction(() =>
      window.layoutEffects
        .filter(({ probe }) => probe === 'reentry' || probe === 'flip')
        .every(({ animation }) => animation.playState === 'idle'),
    );
    await toggle.press('Enter');
    await page.waitForFunction(() =>
      document.querySelector('docs-extensions .layout').classList.contains('expanded'),
    );
    const reduced = await flip.evaluate((element) => ({
      count: window.layoutEffects.filter(({ probe }) => probe === 'flip').length,
      transform: getComputedStyle(element).transform,
      inline: element.style.transform,
    }));
    assert.deepEqual(
      reduced,
      { count: 2, transform: 'none', inline: '' },
      'reduced motion still changes layout without effects or stale styles',
    );

    stage = 'zero-area FLIP bounds';
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForFunction(() => !document.documentElement.hasAttribute('data-hy-motion'));
    await toggle.press('Enter');
    await page.waitForFunction(
      () => window.layoutEffects.filter(({ probe }) => probe === 'flip').length === 3,
    );
    await flip.evaluate((element) => {
      window.layoutEffects
        .filter(({ probe }) => probe === 'flip')
        .at(-1)
        .animation.finish();
      element.style.display = 'none';
      element.querySelector('button').click();
      element.style.removeProperty('display');
    });
    await page.waitForFunction(() =>
      document.querySelector('docs-extensions .layout').classList.contains('expanded'),
    );
    await flip.evaluate((element) => {
      element.querySelector('button').click();
      element.style.display = 'none';
    });
    await page.waitForFunction(
      () => !document.querySelector('docs-extensions .layout').classList.contains('expanded'),
    );
    const geometry = await flip.evaluate((element) => {
      element.style.removeProperty('display');
      return {
        count: window.layoutEffects.filter(({ probe }) => probe === 'flip').length,
        transform: getComputedStyle(element).transform,
        inline: element.style.transform,
      };
    });
    assert.deepEqual(
      geometry,
      { count: 3, transform: 'none', inline: '' },
      'zero-area start/end bounds do not start a FLIP or leave stale styles',
    );
    console.log('Stagger and FLIP: fade, re-entry, reduced motion and zero geometry verified.');
  } catch (error) {
    throw new Error(`${stage}: ${error.message}`, { cause: error });
  } finally {
    await page.close();
  }
}

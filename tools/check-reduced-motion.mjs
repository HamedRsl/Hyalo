/** Exercise the real DocsSettings -> HyMotion -> rendered CSS path in Chromium. */
export async function checkReducedMotion(browser, base) {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  page.setDefaultTimeout(8_000);
  const marker = (value) =>
    page.waitForFunction(
      (expected) => document.documentElement.getAttribute('data-hy-motion') === expected,
      value,
    );
  const choose = async (group, option) => {
    await page.getByRole('button', { name: 'Display settings' }).click();
    await page.locator(`hy-segmented[aria-label="${group}"] label`, { hasText: option }).click();
    await page.keyboard.press('Escape');
  };
  const pointerStyles = (reduced) =>
    page.waitForFunction((expected) => {
      const tilt = document.querySelector('main .hy-tilt');
      const magnetic = document.querySelector('main .hy-magnetic');
      if (!tilt || !magnetic) return false;
      const t = getComputedStyle(tilt);
      const m = getComputedStyle(magnetic);
      // The button may still transition non-positional feedback; magnetic translation itself is off.
      const off =
        t.transform === 'none' && m.translate === 'none' && t.transitionProperty === 'none';
      return expected ? off : t.transform !== 'none' && m.translate !== 'none';
    }, reduced);
  const tabTransition = (reduced) =>
    page.waitForFunction((expected) => {
      const indicator = document.querySelector('main hy-tab-bar .active-indicator');
      const active = document.querySelector('main hy-tab-bar a[aria-current="page"]');
      if (!indicator || indicator.hidden || !active) return false;
      return [indicator, active].every(
        (element) => (getComputedStyle(element).transitionProperty === 'none') === expected,
      );
    }, reduced);
  let stage = 'initial full motion';
  try {
    await page.goto(base + '/motion');
    await choose('Fidelity', 'High');
    await marker(null);
    await pointerStyles(false);

    stage = 'OS preference with Full selected';
    await choose('Motion', 'Full');
    await marker('full');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await marker('reduced');
    await pointerStyles(true);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await marker('full');
    await pointerStyles(false);

    stage = 'app preference';
    await choose('Motion', 'Reduced');
    await marker('reduced');
    await pointerStyles(true);
    await choose('Motion', 'System');
    await marker(null);
    await pointerStyles(false);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await marker('reduced');
    await pointerStyles(true);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await marker(null);

    stage = 'tab bar transitions';
    await page.goto(base + '/components/tab-bar');
    await choose('Fidelity', 'High');
    const activate = () =>
      page.locator('main hy-tab-bar a[href]:not([aria-current])').first().click();
    await activate();
    await tabTransition(false);
    await choose('Motion', 'Reduced');
    await marker('reduced');
    await tabTransition(true);
    await choose('Motion', 'System');
    await marker(null);
    await activate();
    await tabTransition(false);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await marker('reduced');
    await tabTransition(true);
    console.log(
      'Reduced motion: live OS and app settings, pointer styles, and Tab Bar transitions verified.',
    );
  } catch (error) {
    const styles = await page
      .evaluate(() => ({
        marker: document.documentElement.dataset.hyMotion ?? null,
        fidelity: document.documentElement.dataset.hyFidelity ?? null,
        media: matchMedia('(prefers-reduced-motion: reduce)').matches,
        controls: ['.hy-tilt', '.hy-magnetic', 'hy-tab-bar .active-indicator'].map((selector) => {
          const node = document.querySelector(`main ${selector}`);
          if (!node) return null;
          const { transform, translate, transitionProperty } = getComputedStyle(node);
          return { selector, transform, translate, transitionProperty };
        }),
      }))
      .catch(() => null);
    throw new Error(`${stage}: ${error.message}; ${JSON.stringify(styles)}`, { cause: error });
  } finally {
    await page.close();
  }
}

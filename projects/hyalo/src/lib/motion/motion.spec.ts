import { createEnvironmentInjector, EnvironmentInjector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHyalo } from '../core/config';
import type { HyGsap } from '../core/gsap';
import { HyFidelity } from '../fidelity/fidelity';
import { HyMotion } from './motion';

describe('HyMotion', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-hy-motion');
    vi.unstubAllGlobals();
  });

  it('can force reduced motion and mirrors it to the root element', () => {
    const motion = TestBed.inject(HyMotion);
    motion.setReduced(true);
    expect(motion.reduced()).toBe(true);
    expect(motion.enabled()).toBe(false);
    expect(document.documentElement.dataset['hyMotion']).toBe('reduced');
  });

  it('keeps the effective root marker in sync as OS and app preferences change', () => {
    const media = new EventTarget() as MediaQueryList & { matches: boolean };
    media.matches = true;
    const changeOS = (reduce: boolean) => {
      media.matches = reduce;
      media.dispatchEvent(new Event('change'));
    };
    vi.stubGlobal('matchMedia', (query: string) =>
      query.includes('prefers-reduced-motion') ? media : { matches: false },
    );
    const motion = TestBed.inject(HyMotion);
    const check = (reduce: boolean, marker: string | null) => {
      expect(motion.reduced()).toBe(reduce);
      expect(document.documentElement.getAttribute('data-hy-motion')).toBe(marker);
    };
    check(true, 'reduced');
    motion.setReduced(false);
    check(true, 'reduced');
    changeOS(false);
    check(false, 'full');
    changeOS(true);
    check(true, 'reduced');
    motion.setReduced(null);
    check(true, 'reduced');
    changeOS(false);
    check(false, null);
    motion.setReduced(true);
    changeOS(true);
    changeOS(false);
    check(true, 'reduced');
    motion.setReduced(null);
    check(false, null);
  });

  it('returns to full motion when the OS setting changes after injector recreation', () => {
    const media = new EventTarget() as MediaQueryList & { matches: boolean };
    media.matches = true;
    vi.stubGlobal('matchMedia', (query: string) =>
      query.includes('prefers-reduced-motion') ? media : { matches: false },
    );

    expect(TestBed.inject(HyMotion).reduced()).toBe(true);
    TestBed.resetTestingModule();
    const recreated = TestBed.inject(HyMotion);
    expect(recreated.reduced()).toBe(true);

    media.matches = false;
    media.dispatchEvent(new Event('change'));
    expect(recreated.reduced()).toBe(false);
    expect(document.documentElement.hasAttribute('data-hy-motion')).toBe(false);
  });

  it('accepts a new app marker when the document was changed between injectors', () => {
    const motion = TestBed.inject(HyMotion);
    motion.setReduced(true);

    TestBed.resetTestingModule();
    document.documentElement.removeAttribute('data-hy-motion');
    expect(TestBed.inject(HyMotion).reduced()).toBe(false);
  });

  it('shares app preference changes between live injectors for the same document', () => {
    const media = new EventTarget() as MediaQueryList & { matches: boolean };
    media.matches = false;
    vi.stubGlobal('matchMedia', (query: string) =>
      query.includes('prefers-reduced-motion') ? media : { matches: false },
    );
    const root = TestBed.inject(EnvironmentInjector);
    const child = createEnvironmentInjector([HyMotion], root);
    try {
      const first = root.get(HyMotion);
      const second = child.get(HyMotion);
      first.setReduced(true);
      expect(second.reduced()).toBe(true);
      media.dispatchEvent(new Event('change'));
      expect(document.documentElement.dataset['hyMotion']).toBe('reduced');
      second.setReduced(null);
      expect(first.reduced()).toBe(false);
      expect(document.documentElement.hasAttribute('data-hy-motion')).toBe(false);
    } finally {
      child.destroy();
    }
  });

  it('disables effects on the low tier', () => {
    const motion = TestBed.inject(HyMotion);
    TestBed.inject(HyFidelity).setTier('low');
    expect(motion.enabled()).toBe(false);
  });

  it('resolves gsap to null without a loader', async () => {
    expect(await TestBed.inject(HyMotion).gsap()).toBeNull();
  });

  it('loads gsap once through the configured loader', async () => {
    const fake = {} as HyGsap;
    const loader = vi.fn(() => Promise.resolve(fake));
    TestBed.configureTestingModule({ providers: [provideHyalo({ gsap: loader })] });
    const motion = TestBed.inject(HyMotion);
    expect(await motion.gsap()).toBe(fake);
    await motion.gsap();
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('shares each in-flight GSAP load, retries failures, and caches the successful result', async () => {
    const fake = {} as HyGsap;
    let reject!: (reason: Error) => void;
    const loader = vi
      .fn<() => Promise<HyGsap>>()
      .mockImplementationOnce(() => new Promise((_, fail) => (reject = fail)))
      .mockResolvedValueOnce(fake);
    TestBed.configureTestingModule({ providers: [provideHyalo({ gsap: loader })] });
    const motion = TestBed.inject(HyMotion);
    const first = motion.gsap();
    expect(motion.gsap()).toBe(first);
    await Promise.resolve();
    expect(loader).toHaveBeenCalledTimes(1);
    reject(new Error('temporarily unavailable'));
    expect(await first).toBeNull();

    const retry = motion.gsap();
    expect(motion.gsap()).toBe(retry);
    expect(await retry).toBe(fake);
    expect(motion.gsap()).toBe(retry);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('falls back to CSS if an optional GSAP loader throws before returning a promise', async () => {
    const fake = {} as HyGsap;
    const loader = vi
      .fn<() => Promise<HyGsap>>()
      .mockImplementationOnce(() => {
        throw new Error('not ready');
      })
      .mockResolvedValueOnce(fake);
    TestBed.configureTestingModule({ providers: [provideHyalo({ gsap: loader })] });
    const motion = TestBed.inject(HyMotion);
    expect(await motion.gsap()).toBeNull();
    expect(await motion.gsap()).toBe(fake);
  });
});

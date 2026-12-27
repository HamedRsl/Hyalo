import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HyPalette } from '@hyalo/angular/theme';
import {
  DocsSettings,
  LEGACY_LANDING_TOKENS_KEY,
  PALETTE_KEY,
  THEME_KEY,
  THEME_TOKENS_KEY,
  parseThemeTokens,
} from './settings';
import { resolveHomeHref } from './app';

describe('DocsSettings shared theme contract', () => {
  const clearRootTokens = (): void => {
    const style = document.documentElement.style;
    for (const prop of [
      '--hy-bg',
      '--hy-surface-1',
      '--hy-surface-2',
      '--hy-ink',
      '--hy-ink-2',
      '--hy-line',
      '--hy-primary',
      '--hy-primary-hover',
      '--hy-primary-ink',
      '--hy-primary-wash',
      '--hy-focus-ring',
      '--hy-radius-s',
      '--hy-radius-m',
      '--hy-radius-l',
      '--hy-glass-blur',
      '--hy-control-sm',
      '--hy-control-md',
      '--hy-control-lg',
      '--hy-button-radius',
    ]) {
      style.removeProperty(prop);
    }
  };

  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-hy-theme');
    clearRootTokens();
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-hy-theme');
    clearRootTokens();
  });

  it('initializes theme from hy-theme in localStorage and persists changes', () => {
    localStorage.setItem(THEME_KEY, 'light');
    TestBed.configureTestingModule({});
    const settings = TestBed.inject(DocsSettings);
    TestBed.tick();

    expect(settings.theme()).toBe('light');
    expect(document.documentElement.getAttribute('data-hy-theme')).toBe('light');

    settings.theme.set('dark');
    TestBed.tick();
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    expect(document.documentElement.getAttribute('data-hy-theme')).toBe('dark');

    settings.theme.set('system');
    TestBed.tick();
    expect(localStorage.getItem(THEME_KEY)).toBe('system');
    expect(document.documentElement.hasAttribute('data-hy-theme')).toBe(false);
  });

  it('clears hy-theme-tokens, legacy hyalo-theme-tokens-1, and inline --hy-* overrides when choosing a docs palette', async () => {
    const use = vi.fn().mockResolvedValue(undefined);
    localStorage.setItem(
      THEME_TOKENS_KEY,
      JSON.stringify({ '--hy-primary': '#ffff00', '--hy-radius-s': '12px' }),
    );
    localStorage.setItem(
      LEGACY_LANDING_TOKENS_KEY,
      JSON.stringify({
        primary: '#ffff00',
        radius: 1.5,
        blur: 25,
        density: 'regular',
        shape: 'pill',
      }),
    );
    document.documentElement.style.setProperty('--hy-primary', '#ffff00');
    document.documentElement.style.setProperty('--hy-radius-s', '12px');

    TestBed.configureTestingModule({
      providers: [
        {
          provide: HyPalette,
          useValue: {
            selected: () => null,
            current: () => null,
            use,
            preload: () => undefined,
          },
        },
      ],
    });
    const settings = TestBed.inject(DocsSettings);
    settings.setPalette('aurora');
    await Promise.resolve();
    await Promise.resolve();

    expect(use).toHaveBeenCalledWith('aurora');
    expect(localStorage.getItem(PALETTE_KEY)).toBe('aurora');
    expect(localStorage.getItem(THEME_TOKENS_KEY)).toBeNull();
    expect(localStorage.getItem(LEGACY_LANDING_TOKENS_KEY)).toBeNull();
    expect(document.documentElement.style.getPropertyValue('--hy-primary')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--hy-radius-s')).toBe('');
  });

  it('still removes both token keys on palette reset even when hy-theme-tokens contains malformed JSON', async () => {
    const use = vi.fn().mockResolvedValue(undefined);
    localStorage.setItem(THEME_TOKENS_KEY, '{not-valid-json');
    localStorage.setItem(LEGACY_LANDING_TOKENS_KEY, JSON.stringify({ primary: '#ffff00' }));
    document.documentElement.style.setProperty('--hy-primary', '#ffff00');

    TestBed.configureTestingModule({
      providers: [
        {
          provide: HyPalette,
          useValue: {
            selected: () => null,
            current: () => null,
            use,
            preload: () => undefined,
          },
        },
      ],
    });
    const settings = TestBed.inject(DocsSettings);
    settings.setPalette('ember');
    await Promise.resolve();
    await Promise.resolve();

    expect(localStorage.getItem(PALETTE_KEY)).toBe('ember');
    expect(localStorage.getItem(THEME_TOKENS_KEY)).toBeNull();
    expect(localStorage.getItem(LEGACY_LANDING_TOKENS_KEY)).toBeNull();
    expect(document.documentElement.style.getPropertyValue('--hy-primary')).toBe('');
  });

  it('syncs hy-theme, hy-theme-tokens, hy-palette, and storage clear events across tabs', () => {
    const use = vi.fn().mockResolvedValue(undefined);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: HyPalette,
          useValue: {
            selected: () => null,
            current: () => null,
            use,
            preload: () => undefined,
          },
        },
      ],
    });
    const settings = TestBed.inject(DocsSettings);
    TestBed.tick();
    expect(settings.theme()).toBe('system');

    const doc = TestBed.inject(DOCUMENT);

    localStorage.setItem(THEME_KEY, 'light');
    doc.defaultView?.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY }));
    TestBed.tick();
    expect(settings.theme()).toBe('light');
    expect(document.documentElement.getAttribute('data-hy-theme')).toBe('light');

    localStorage.setItem(
      THEME_TOKENS_KEY,
      JSON.stringify({
        '--hy-primary': '#ffff00',
        '--hy-bg': 'url(https://evil.example/x.png)',
        color: 'red',
      }),
    );
    doc.defaultView?.dispatchEvent(new StorageEvent('storage', { key: THEME_TOKENS_KEY }));
    expect(document.documentElement.style.getPropertyValue('--hy-primary')).toBe('#ffff00');
    expect(document.documentElement.style.getPropertyValue('--hy-bg')).toBe('');

    localStorage.removeItem(THEME_TOKENS_KEY);
    doc.defaultView?.dispatchEvent(new StorageEvent('storage', { key: THEME_TOKENS_KEY }));
    expect(document.documentElement.style.getPropertyValue('--hy-primary')).toBe('');

    localStorage.setItem(PALETTE_KEY, 'orchid');
    doc.defaultView?.dispatchEvent(new StorageEvent('storage', { key: PALETTE_KEY }));
    expect(use).toHaveBeenCalledWith('orchid');

    localStorage.setItem(THEME_TOKENS_KEY, JSON.stringify({ '--hy-primary': '#123456' }));
    doc.defaultView?.dispatchEvent(new StorageEvent('storage', { key: THEME_TOKENS_KEY }));
    expect(document.documentElement.style.getPropertyValue('--hy-primary')).toBe('#123456');

    localStorage.clear();
    doc.defaultView?.dispatchEvent(new StorageEvent('storage', { key: null }));
    TestBed.tick();
    expect(settings.theme()).toBe('system');
    expect(document.documentElement.style.getPropertyValue('--hy-primary')).toBe('');
    expect(use).toHaveBeenCalledWith(null);
  });

  it('validates theme tokens strictly in parseThemeTokens', () => {
    expect(
      parseThemeTokens(
        JSON.stringify({
          '--hy-primary': '#ffff00',
          '--hy-button-radius': 'var(--hy-radius-s)',
          '--hy-bad-url': 'url(https://evil.example)',
          '--hy-bad-expr': 'expression(alert(1))',
          '--hy-bad-semi': '#fff; background: red',
          'not-hy': '#fff',
        }),
      ),
    ).toEqual({
      '--hy-primary': '#ffff00',
      '--hy-button-radius': 'var(--hy-radius-s)',
    });
    expect(parseThemeTokens('{bad')).toEqual({});
    expect(parseThemeTokens(null)).toEqual({});
  });

  it('clears scheme-dependent inline and stored tokens on light-to-dark switch while retaining shape and density tokens', () => {
    const landingLightTokens: Record<string, string> = {
      '--hy-bg': '#f3efe8',
      '--hy-surface-1': '#fbf9f5',
      '--hy-ink': '#1a1714',
      '--hy-line': 'rgb(26 23 20 / 0.14)',
      '--hy-primary': '#b33b0a',
      '--hy-focus-ring': '0 0 0 2px var(--hy-bg), 0 0 0 4px var(--hy-primary)',
      '--hy-radius-s': '12px',
      '--hy-glass-blur': '16px',
      '--hy-control-md': '2.25rem',
      '--hy-button-radius': 'var(--hy-radius-s)',
    };
    localStorage.setItem(THEME_KEY, 'light');
    localStorage.setItem(THEME_TOKENS_KEY, JSON.stringify(landingLightTokens));
    for (const [key, value] of Object.entries(landingLightTokens)) {
      document.documentElement.style.setProperty(key, value);
    }

    TestBed.configureTestingModule({});
    const settings = TestBed.inject(DocsSettings);
    TestBed.tick();

    // Initial hydration keeps the imported light-scheme tokens intact.
    expect(document.documentElement.getAttribute('data-hy-theme')).toBe('light');
    expect(document.documentElement.style.getPropertyValue('--hy-bg')).toBe('#f3efe8');

    // Switching to dark without selecting a palette clears scheme-dependent overrides.
    settings.theme.set('dark');
    TestBed.tick();

    expect(document.documentElement.getAttribute('data-hy-theme')).toBe('dark');
    expect(localStorage.getItem(THEME_KEY)).toBe('dark');
    expect(document.documentElement.style.getPropertyValue('--hy-bg')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--hy-surface-1')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--hy-ink')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--hy-line')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--hy-primary')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--hy-focus-ring')).toBe('');

    // Shape, blur, and density tokens survive the theme switch.
    expect(document.documentElement.style.getPropertyValue('--hy-radius-s')).toBe('12px');
    expect(document.documentElement.style.getPropertyValue('--hy-glass-blur')).toBe('16px');
    expect(document.documentElement.style.getPropertyValue('--hy-control-md')).toBe('2.25rem');
    expect(document.documentElement.style.getPropertyValue('--hy-button-radius')).toBe(
      'var(--hy-radius-s)',
    );
    expect(JSON.parse(localStorage.getItem(THEME_TOKENS_KEY) ?? '{}')).toEqual({
      '--hy-radius-s': '12px',
      '--hy-glass-blur': '16px',
      '--hy-control-md': '2.25rem',
      '--hy-button-radius': 'var(--hy-radius-s)',
    });
  });

  it('clears scheme-dependent inline and stored tokens on dark-to-light switch while retaining shape and density tokens', () => {
    const landingDarkTokens: Record<string, string> = {
      '--hy-bg': '#101218',
      '--hy-surface-1': '#1a1d24',
      '--hy-ink': '#f4f1ea',
      '--hy-primary': '#fb923c',
      '--hy-radius-s': '4px',
      '--hy-control-sm': '1.75rem',
      '--hy-control-md': '2.25rem',
      '--hy-button-radius': 'var(--hy-radius-m)',
    };
    localStorage.setItem(THEME_KEY, 'dark');
    localStorage.setItem(THEME_TOKENS_KEY, JSON.stringify(landingDarkTokens));
    for (const [key, value] of Object.entries(landingDarkTokens)) {
      document.documentElement.style.setProperty(key, value);
    }

    TestBed.configureTestingModule({});
    const settings = TestBed.inject(DocsSettings);
    TestBed.tick();

    expect(document.documentElement.getAttribute('data-hy-theme')).toBe('dark');
    expect(document.documentElement.style.getPropertyValue('--hy-bg')).toBe('#101218');

    settings.theme.set('light');
    TestBed.tick();

    expect(document.documentElement.getAttribute('data-hy-theme')).toBe('light');
    expect(localStorage.getItem(THEME_KEY)).toBe('light');
    expect(document.documentElement.style.getPropertyValue('--hy-bg')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--hy-surface-1')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--hy-ink')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--hy-primary')).toBe('');

    expect(document.documentElement.style.getPropertyValue('--hy-radius-s')).toBe('4px');
    expect(document.documentElement.style.getPropertyValue('--hy-control-sm')).toBe('1.75rem');
    expect(document.documentElement.style.getPropertyValue('--hy-control-md')).toBe('2.25rem');
    expect(document.documentElement.style.getPropertyValue('--hy-button-radius')).toBe(
      'var(--hy-radius-m)',
    );
    expect(JSON.parse(localStorage.getItem(THEME_TOKENS_KEY) ?? '{}')).toEqual({
      '--hy-radius-s': '4px',
      '--hy-control-sm': '1.75rem',
      '--hy-control-md': '2.25rem',
      '--hy-button-radius': 'var(--hy-radius-m)',
    });
  });

  it('removes hy-theme-tokens completely on theme switch when only scheme-dependent tokens were stored', () => {
    localStorage.setItem(THEME_KEY, 'light');
    localStorage.setItem(
      THEME_TOKENS_KEY,
      JSON.stringify({ '--hy-bg': '#f3efe8', '--hy-ink': '#1a1714' }),
    );
    document.documentElement.style.setProperty('--hy-bg', '#f3efe8');
    document.documentElement.style.setProperty('--hy-ink', '#1a1714');

    TestBed.configureTestingModule({});
    const settings = TestBed.inject(DocsSettings);
    // Switch immediately before the initial effect flush to verify first-tick reconciliation too.
    settings.theme.set('dark');
    TestBed.tick();

    expect(document.documentElement.getAttribute('data-hy-theme')).toBe('dark');
    expect(document.documentElement.style.getPropertyValue('--hy-bg')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--hy-ink')).toBe('');
    expect(localStorage.getItem(THEME_TOKENS_KEY)).toBeNull();
  });

  it('clears scheme-dependent inline tokens on shared hy-theme storage changes while retaining shape/density tokens', () => {
    const lightTokens = {
      '--hy-bg': '#f3efe8',
      '--hy-ink': '#1a1714',
      '--hy-radius-s': '12px',
      '--hy-control-md': '2.25rem',
    };
    localStorage.setItem(THEME_KEY, 'light');
    localStorage.setItem(THEME_TOKENS_KEY, JSON.stringify(lightTokens));
    for (const [key, value] of Object.entries(lightTokens)) {
      document.documentElement.style.setProperty(key, value);
    }

    TestBed.configureTestingModule({});
    const settings = TestBed.inject(DocsSettings);
    TestBed.tick();
    const doc = TestBed.inject(DOCUMENT);

    // Another tab switches hy-theme from light to dark.
    localStorage.setItem(THEME_KEY, 'dark');
    doc.defaultView?.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY }));
    TestBed.tick();

    expect(settings.theme()).toBe('dark');
    expect(document.documentElement.getAttribute('data-hy-theme')).toBe('dark');
    expect(document.documentElement.style.getPropertyValue('--hy-bg')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--hy-ink')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--hy-radius-s')).toBe('12px');
    expect(document.documentElement.style.getPropertyValue('--hy-control-md')).toBe('2.25rem');

    // If the other tab also publishes dark-scheme tokens, syncing hy-theme-tokens applies them cleanly.
    const darkTokens = {
      '--hy-bg': '#101218',
      '--hy-radius-s': '12px',
      '--hy-control-md': '2.25rem',
    };
    localStorage.setItem(THEME_TOKENS_KEY, JSON.stringify(darkTokens));
    doc.defaultView?.dispatchEvent(new StorageEvent('storage', { key: THEME_TOKENS_KEY }));
    expect(document.documentElement.style.getPropertyValue('--hy-bg')).toBe('#101218');
    expect(document.documentElement.style.getPropertyValue('--hy-radius-s')).toBe('12px');
  });
});

describe('resolveHomeHref', () => {
  it('resolves parent landing path for root, hosted /docs/, and subpath deployments', () => {
    expect(resolveHomeHref('http://localhost:4200/')).toBe('/');
    expect(resolveHomeHref('https://hyalo.dev/docs/')).toBe('/');
    expect(resolveHomeHref('https://hamedrsl.github.io/hyalo-site/docs/')).toBe('/hyalo-site/');
    expect(resolveHomeHref('')).toBe('/');
  });

  it('falls back to <base href> when document.baseURI throws during SSR', () => {
    const ssrDoc = {
      get baseURI(): string {
        throw new Error('NotYetImplemented');
      },
      querySelector: (selector: string) =>
        selector === 'base' ? { getAttribute: () => '/hyalo-site/docs/' } : null,
    } as unknown as Document;
    expect(resolveHomeHref(ssrDoc)).toBe('/hyalo-site/');
  });
});

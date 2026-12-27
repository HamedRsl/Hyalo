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
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-hy-theme');
    document.documentElement.style.removeProperty('--hy-primary');
    document.documentElement.style.removeProperty('--hy-radius-s');
    document.documentElement.style.removeProperty('--hy-bg');
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-hy-theme');
    document.documentElement.style.removeProperty('--hy-primary');
    document.documentElement.style.removeProperty('--hy-radius-s');
    document.documentElement.style.removeProperty('--hy-bg');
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

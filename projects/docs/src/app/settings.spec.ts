import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HyPalette } from '@hyalo/angular/theme';
import { DocsSettings, THEME_KEY, THEME_TOKENS_KEY } from './settings';
import { resolveHomeHref } from './app';

describe('DocsSettings shared theme contract', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-hy-theme');
    document.documentElement.style.removeProperty('--hy-primary');
    document.documentElement.style.removeProperty('--hy-radius-s');
  });

  afterEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-hy-theme');
    document.documentElement.style.removeProperty('--hy-primary');
    document.documentElement.style.removeProperty('--hy-radius-s');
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

  it('clears hy-theme-tokens and inline --hy-* overrides when choosing a docs palette', async () => {
    const use = vi.fn().mockResolvedValue(undefined);
    localStorage.setItem(
      THEME_TOKENS_KEY,
      JSON.stringify({ '--hy-primary': '#e11d48', '--hy-radius-s': '12px' }),
    );
    document.documentElement.style.setProperty('--hy-primary', '#e11d48');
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
    expect(localStorage.getItem(THEME_TOKENS_KEY)).toBeNull();
    expect(document.documentElement.style.getPropertyValue('--hy-primary')).toBe('');
    expect(document.documentElement.style.getPropertyValue('--hy-radius-s')).toBe('');
  });

  it('syncs theme when another tab updates hy-theme via storage event', () => {
    TestBed.configureTestingModule({});
    const settings = TestBed.inject(DocsSettings);
    TestBed.tick();
    expect(settings.theme()).toBe('system');

    localStorage.setItem(THEME_KEY, 'light');
    const doc = TestBed.inject(DOCUMENT);
    doc.defaultView?.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY }));
    TestBed.tick();
    expect(settings.theme()).toBe('light');
    expect(document.documentElement.getAttribute('data-hy-theme')).toBe('light');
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

import { Injector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HyLocale, ɵinjectLocaleMessages } from './appearance';
import { provideHyalo } from './lib/core/config';
import { definedLabels, localeMessages, pickLocaleMessages, resolveLocale } from './locale-text';

describe('locale text', () => {
  const messages = { en: 'Search', fa: 'جست‌وجو' };

  it.each([
    [undefined, 'en'],
    ['', 'en'],
    ['not a locale!', 'en'],
    ['fa-IR', 'fa-IR'],
  ])('resolves %s to %s', (locale, expected) => {
    expect(resolveLocale(locale)).toBe(expected);
  });

  it.each([
    ['fa', 'جست‌وجو'],
    ['fa-IR', 'جست‌وجو'],
    ['en-US', 'Search'],
    ['de', 'Search'],
    ['', 'Search'],
    ['not a locale!', 'Search'],
  ])('picks the text for %s', (locale, expected) => {
    expect(pickLocaleMessages(messages, locale)).toBe(expected);
  });
});

describe('HyLocale.setLocale', () => {
  it.each([
    ['fa-ir', 'fa-IR'],
    ['', 'en'],
    ['not a locale!', 'en'],
  ])('sets %j as %s without throwing', (value, expected) => {
    const locale = TestBed.inject(HyLocale);
    locale.setLocale(value);
    expect(locale.locale()).toBe(expected);
  });
});

describe('HyLocale starting value', () => {
  it.each([
    [undefined, 'en'],
    ['', 'en'],
    ['not a locale!', 'en'],
    ['fa-ir', 'fa-IR'],
  ])('starts %j from provideHyalo as %s', (value, expected) => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: value })] });
    expect(TestBed.inject(HyLocale).locale()).toBe(expected);
  });
});

describe('definedLabels', () => {
  it('drops undefined and null values and keeps empty text', () => {
    expect(definedLabels({ a: 'A', b: undefined, c: '', d: null })).toEqual({ a: 'A', c: '' });
  });

  it('treats a missing labels object as empty', () => {
    expect(definedLabels(undefined)).toEqual({});
    expect(definedLabels(null)).toEqual({});
  });
});

describe('app locale messages', () => {
  const messages = {
    en: { search: 'Search', clear: 'Clear', close: 'Close' },
    fa: { search: 'جست‌وجو', clear: 'پاک کردن', close: 'بستن' },
  };
  const otherMessages = { en: { search: 'Find' }, fa: { search: 'یافتن' } };

  afterEach(() => vi.restoreAllMocks());

  function resolve(...entries: ReturnType<typeof localeMessages>[]) {
    TestBed.configureTestingModule({ providers: [provideHyalo({ messages: entries })] });
    return TestBed.runInInjectionContext(() => ɵinjectLocaleMessages(messages));
  }

  it('uses a language the kit does not ship, with English for the keys it leaves out', () => {
    const text = resolve(localeMessages('de', messages, { search: 'Suchen', clear: 'Leeren' }));
    TestBed.inject(HyLocale).setLocale('de-AT');
    expect(text()).toEqual({ search: 'Suchen', clear: 'Leeren', close: 'Close' });
  });

  it('puts the exact tag over its language and the app English under both', () => {
    const text = resolve(
      localeMessages('de-CH', messages, { search: 'Suche' }),
      localeMessages('de', messages, { search: 'Suchen', clear: 'Leeren' }),
      localeMessages('en', messages, { close: 'Done' }),
    );
    const locale = TestBed.inject(HyLocale);
    locale.setLocale('de-ch');
    expect(text()).toEqual({ search: 'Suche', clear: 'Leeren', close: 'Done' });
    locale.setLocale('de');
    expect(text()).toEqual({ search: 'Suchen', clear: 'Leeren', close: 'Done' });
  });

  it.each([
    ['de-CH-u-ca-gregory', 'de-CH', 'Suche'],
    ['zh-Hant-TW', 'zh-Hant', '搜尋'],
    ['fa-IR-u-nu-latn', 'fa-IR', 'جستجو'],
  ])('uses the entry for the base of %s', (tag, entry, search) => {
    const text = resolve(localeMessages(entry, messages, { search }));
    TestBed.inject(HyLocale).setLocale(tag);
    expect(text().search).toBe(search);
  });

  it('keeps the built-in English and Persian text when nothing matches', () => {
    const text = resolve(
      localeMessages('de', messages, { search: 'Suchen' }),
      localeMessages('en', messages, { close: 'Done' }),
      localeMessages('de', otherMessages, { search: 'Finden' }),
    );
    const locale = TestBed.inject(HyLocale);
    expect(text()).toEqual({ search: 'Search', clear: 'Clear', close: 'Done' });
    locale.setLocale('fa');
    expect(text()).toEqual(messages.fa);
    locale.setLocale('');
    expect(text()).toEqual({ search: 'Search', clear: 'Clear', close: 'Done' });
  });

  it('changes Persian text without falling back to the app English', () => {
    const text = resolve(
      localeMessages('fa', messages, { close: 'تمام' }),
      localeMessages('en', messages, { search: 'Find' }),
    );
    TestBed.inject(HyLocale).setLocale('fa-IR');
    expect(text()).toEqual({ search: 'جست‌وجو', clear: 'پاک کردن', close: 'تمام' });
  });

  it('lets a later entry win and skips text that is missing or blank', () => {
    const text = resolve(
      localeMessages('de', messages, { search: 'Suche', clear: 'Leeren' }),
      localeMessages('de', messages, { search: 'Suchen', clear: undefined, close: '' }),
      localeMessages('de', messages, { clear: '  ' }),
    );
    TestBed.inject(HyLocale).setLocale('de');
    expect(text()).toEqual({ search: 'Suchen', clear: 'Leeren', close: 'Close' });
  });

  it('keeps blank text where the built-in English is blank too', () => {
    const chart = { en: { prefix: '', suffix: 'data' }, fa: { prefix: 'داده‌های ', suffix: '' } };
    TestBed.configureTestingModule({
      providers: [
        provideHyalo({ messages: [localeMessages('fa', chart, { prefix: '', suffix: 'جدول' })] }),
      ],
    });
    const text = TestBed.runInInjectionContext(() => ɵinjectLocaleMessages(chart, () => 'fa'));
    expect(text()).toEqual({ prefix: '', suffix: 'جدول' });
  });

  it('follows a locale passed by the component', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHyalo({ messages: [localeMessages('de', messages, { close: 'Schließen' })] }),
      ],
    });
    const text = TestBed.runInInjectionContext(() => ɵinjectLocaleMessages(messages, () => 'de'));
    expect(text().close).toBe('Schließen');
  });

  it('keeps the entries of a parent provider', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHyalo({ messages: [localeMessages('de', messages, { search: 'Suchen' })] }),
      ],
    });
    const child = Injector.create({
      providers: [provideHyalo({ messages: [localeMessages('de', messages, { close: 'Zu' })] })],
      parent: TestBed.inject(Injector),
    });
    TestBed.inject(HyLocale).setLocale('de');
    const text = runInInjectionContext(child, () => ɵinjectLocaleMessages(messages));
    expect(text()).toEqual({ search: 'Suchen', clear: 'Clear', close: 'Zu' });
  });

  it('puts a parent region entry over a nearer language entry', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHyalo({ messages: [localeMessages('de-CH', messages, { search: 'Suche' })] }),
      ],
    });
    const section = Injector.create({
      providers: [
        provideHyalo({ messages: [localeMessages('de', messages, { search: 'Finden' })] }),
      ],
      parent: TestBed.inject(Injector),
    });
    const text = runInInjectionContext(section, () => ɵinjectLocaleMessages(messages));
    const locale = TestBed.inject(HyLocale);
    locale.setLocale('de-CH');
    expect(text().search).toBe('Suche');
    locale.setLocale('de-AT');
    expect(text().search).toBe('Finden');
  });

  it.each(['', 'not a locale!', 'de_CH'])('ignores the locale %j and warns in dev mode', (tag) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const text = resolve(localeMessages(tag, messages, { search: 'Suchen' }));
    expect(warn).toHaveBeenCalledOnce();
    expect(text()).toEqual(messages.en);
    TestBed.inject(HyLocale).setLocale(tag);
    expect(text()).toEqual(messages.en);
  });
});

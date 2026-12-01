import { TestBed } from '@angular/core/testing';
import { HyLocale } from './appearance';
import { provideHyalo } from './lib/core/config';
import { definedLabels, pickLocaleMessages, resolveLocale } from './locale-text';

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

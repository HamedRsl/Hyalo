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

describe('definedLabels', () => {
  it('drops undefined and null values and keeps empty text', () => {
    expect(definedLabels({ a: 'A', b: undefined, c: '', d: null })).toEqual({ a: 'A', c: '' });
  });

  it('treats a missing labels object as empty', () => {
    expect(definedLabels(undefined)).toEqual({});
    expect(definedLabels(null)).toEqual({});
  });
});

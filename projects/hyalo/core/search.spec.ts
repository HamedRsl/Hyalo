import { normalizeSearch } from './search';

describe('normalizeSearch', () => {
  it.each([
    ['۱۲٣', '123'],
    ['می‌رود', 'میرود'],
    ['علي كريمي', 'علی کریمی'],
    ['آباد', 'اباد'],
    ['ألف', 'الف'],
    ['إيران', 'ایران'],
  ])('matches %s with %s', (value, query) => {
    expect(normalizeSearch(value, 'fa')).toBe(normalizeSearch(query, 'fa'));
  });

  it('preserves regular spaces and hamza marks on other letters', () => {
    expect(normalizeSearch('می رود', 'fa')).not.toBe(normalizeSearch('میرود', 'fa'));
    expect(normalizeSearch('مسئول', 'fa')).not.toBe(normalizeSearch('مسیول', 'fa'));
  });

  it('applies Turkish case rules before removing marks', () => {
    expect(normalizeSearch('İstanbul', 'tr-TR')).toBe(normalizeSearch('istanbul', 'tr-TR'));
    expect(normalizeSearch('İstanbul', 'en')).toBe(normalizeSearch('istanbul', 'en'));
    expect(normalizeSearch('İstanbul')).toBe(normalizeSearch('istanbul'));
  });

  it('lowercases capitals produced by compatibility decomposition', () => {
    expect(normalizeSearch('\u210c', 'en')).toBe('h');
  });

  it('falls back to English for a blank or invalid locale', () => {
    expect(normalizeSearch('Ab', '')).toBe('ab');
    expect(normalizeSearch('Ab', 'not a locale!')).toBe('ab');
  });

  it('matches ASCII queries against Turkish dotless and dotted i', () => {
    expect(normalizeSearch('IBM', 'tr')).toBe(normalizeSearch('ibm', 'tr'));
    expect(normalizeSearch('Diyarbakır', 'en')).toBe(normalizeSearch('diyarbakir', 'en'));
    expect(normalizeSearch('ISTANBUL', 'tr-TR')).toBe(normalizeSearch('istanbul', 'tr-TR'));
  });
});

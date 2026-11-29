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
});

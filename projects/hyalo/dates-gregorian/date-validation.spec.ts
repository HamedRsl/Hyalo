import { HyGregorianDateAdapter } from './date-adapter';
import { isDateAvailable, isDateRangeValid } from './date-validation';

it('counts both endpoints across leap day and rejects unavailable endpoints', () => {
  const adapter = new HyGregorianDateAdapter();
  const range = { start: '2024-02-28', end: '2024-03-01' };
  const available = (date: string) =>
    isDateAvailable(date, adapter, range.start, range.end, (day) => day === '2024-02-29');
  expect(isDateRangeValid(range, adapter, 3, 3, available)).toBe(true);
  expect(isDateRangeValid(range, adapter, 1, 2, available)).toBe(false);
  for (const end of ['2024-02-29', '2024-03-02', 'invalid']) {
    expect(isDateRangeValid({ ...range, end }, adapter, 1, undefined, available)).toBe(false);
  }
});

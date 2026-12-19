import { dateEpoch, type HyDate, type HyDateAdapter, type HyDateRange } from './date-adapter';

export function isDateAvailable(
  date: HyDate,
  adapter: HyDateAdapter<HyDate>,
  min: HyDate | undefined,
  max: HyDate | undefined,
  disabled: (date: HyDate) => boolean,
): boolean {
  return date >= (min ?? adapter.min) && date <= (max ?? adapter.max) && !disabled(date);
}

export function isDateRangeValid(
  range: HyDateRange,
  adapter: HyDateAdapter<HyDate>,
  minDays: number,
  maxDays: number | undefined,
  available: (date: HyDate) => boolean,
): boolean {
  const { start, end } = range;
  if (!adapter.deserialize(start) || !adapter.deserialize(end) || start > end) return false;
  const days = (dateEpoch(end) - dateEpoch(start)) / 86400000 + 1;
  return (
    days >= Math.max(1, minDays) &&
    (maxDays === undefined || days <= maxDays) &&
    available(start) &&
    available(end)
  );
}

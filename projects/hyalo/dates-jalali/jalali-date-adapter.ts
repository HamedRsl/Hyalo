import { toGregorian, toJalaali, isValidJalaaliDate } from 'jalaali-js';
import {
  dateEpoch,
  ɵIsoDateAdapter as IsoDateAdapter,
  type HyDate,
  type HyDateParts,
} from '@hyalo/angular/dates';

/** Calendar conversion stays independent of browser ICU leap-year choices. */
export class HyJalaliDateAdapter extends IsoDateAdapter {
  readonly calendar = 'persian' as const;
  readonly min = '1821-03-21';
  readonly max = '2222-03-20';
  private readonly monthNames = new Map<string, readonly string[]>();
  parts(value: HyDate): HyDateParts {
    const date = new Date(dateEpoch(value));
    const { jy, jm, jd } = toJalaali(
      date.getUTCFullYear(),
      date.getUTCMonth() + 1,
      date.getUTCDate(),
    );
    return { year: jy, month: jm, day: jd };
  }
  create(year: number, month: number, day: number): HyDate | undefined {
    if (
      ![year, month, day].every(Number.isInteger) ||
      year < 1200 ||
      year > 1600 ||
      !isValidJalaaliDate(year, month, day)
    )
      return undefined;
    const { gy, gm, gd } = toGregorian(year, month, day);
    return new Date(Date.UTC(gy, gm - 1, gd)).toISOString().slice(0, 10);
  }
  override format(
    value: HyDate,
    locale: string,
    options: Intl.DateTimeFormatOptions = { dateStyle: 'long' },
  ): string {
    const canonical = this.parts(value);
    const parts = new Intl.DateTimeFormat(locale, {
      ...options,
      calendar: 'persian',
      timeZone: 'UTC',
    }).formatToParts(new Date(dateEpoch(value)));
    const number = (value: number, digits = 1): string =>
      new Intl.NumberFormat(locale, { useGrouping: false, minimumIntegerDigits: digits }).format(
        value,
      );
    return parts
      .map((part) => {
        if (part.type === 'year')
          return number(
            options.year === '2-digit' ? canonical.year % 100 : canonical.year,
            options.year === '2-digit' ? 2 : 1,
          );
        if (part.type === 'day') return number(canonical.day, options.day === '2-digit' ? 2 : 1);
        if (part.type !== 'month') return part.value;
        if (!/\p{Letter}/u.test(part.value))
          return number(canonical.month, options.month === '2-digit' ? 2 : 1);
        const width =
          options.month === 'short' || options.month === 'narrow' ? options.month : 'long';
        const key = locale + ':' + width;
        let names = this.monthNames.get(key);
        if (!names) {
          const formatter = new Intl.DateTimeFormat(locale, {
            calendar: 'persian',
            timeZone: 'UTC',
            month: width,
          });
          names = Array.from({ length: 12 }, (_, index) => {
            const date = toGregorian(1400, index + 1, 15);
            return (
              formatter
                .formatToParts(new Date(Date.UTC(date.gy, date.gm - 1, date.gd)))
                .find((part) => part.type === 'month')?.value ?? ''
            );
          });
          this.monthNames.set(key, names);
        }
        return names[canonical.month - 1] ?? '';
      })
      .join('');
  }
}

import { TestBed } from '@angular/core/testing';
import { HyLocale, normalizeDigits } from '@hyalo/angular/core';
import HyDatePickerPage from './date-picker';
import HySearchFieldPage from './search-field';

describe('documentation demo locale', () => {
  it('switches the appointment from Gregorian to Jalali without changing its date', async () => {
    const fixture = TestBed.createComponent(HyDatePickerPage);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector<HTMLInputElement>('hy-date-picker input')!;
    expect(normalizeDigits(input.value)).toBe('2026/11/16');

    TestBed.inject(HyLocale).setLocale('fa');
    await fixture.whenStable();
    expect(normalizeDigits(input.value)).toBe('1405/08/25');

    TestBed.inject(HyLocale).setLocale('en');
    await fixture.whenStable();
    expect(normalizeDigits(input.value)).toBe('2026/11/16');
  });

  it('numbers the calendar days in the selected calendar', async () => {
    const fixture = TestBed.createComponent(HyDatePickerPage);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const firstDay = () =>
      root.querySelector('hy-calendar button:not([data-outside]) span')!.textContent;
    expect(firstDay()).toBe('01');

    TestBed.inject(HyLocale).setLocale('fa');
    await fixture.whenStable();
    expect(firstDay()).toBe('۰۱');
  });

  it('switches the visible search example text to Persian', async () => {
    const fixture = TestBed.createComponent(HySearchFieldPage);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const input = root.querySelector<HTMLInputElement>('input[type=search]')!;
    expect(input.placeholder).toBe('Project name');

    TestBed.inject(HyLocale).setLocale('fa');
    await fixture.whenStable();
    expect(input.placeholder).toBe('نام پروژه');
    expect(root.textContent).toContain('همهٔ پروژه‌ها');
  });
});

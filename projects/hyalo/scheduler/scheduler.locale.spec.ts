import { TestBed } from '@angular/core/testing';
import type { Calendar, CalendarApi, CalendarOptions } from '@fullcalendar/core';
import { HyLocale, localeMessages, provideHyalo } from '@hyalo/angular/core';
import {
  HY_SCHEDULER_CALENDAR_MESSAGES,
  HY_SCHEDULER_LOADER,
  HY_SCHEDULER_MESSAGES,
  HY_SCHEDULER_VIEW_MESSAGES,
  HyScheduler,
} from './scheduler';

const pending = () => new Promise<never>(() => undefined);
const render = async (
  inputs: Record<string, unknown>,
  loader: () => Promise<unknown> = pending,
) => {
  TestBed.configureTestingModule({
    providers: [{ provide: HY_SCHEDULER_LOADER, useValue: loader }],
  });
  const fixture = TestBed.createComponent(HyScheduler);
  fixture.componentRef.setInput('label', 'Team');
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  await fixture.whenStable();
  await Promise.resolve();
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const buttons = [...root.querySelectorAll('.toolbar > button')];
  return {
    root,
    texts: buttons.map((button) => button.textContent?.trim()),
    names: buttons.map((button) => button.getAttribute('aria-label')),
  };
};
const capture = () => {
  const seen: CalendarOptions[] = [];
  const calendar = {
    getOption: () => [],
    view: { type: 'dayGridMonth', title: '' },
    getDate: () => new Date('2026-11-18T00:00:00Z'),
    render: () => undefined,
    destroy: () => undefined,
    updateSize: () => undefined,
    resetOptions: (value: CalendarOptions) => seen.push(value),
  };
  const loader = async () => ({
    createCalendar: (_element: HTMLElement, value: CalendarOptions) => {
      seen.push(value);
      return calendar as unknown as Calendar;
    },
  });
  return { seen, loader };
};

describe('scheduler localization', () => {
  it('uses app messages for toolbar, view names and FullCalendar hints', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHyalo({
          locale: 'de-AT',
          messages: [
            localeMessages('de', HY_SCHEDULER_MESSAGES, { today: 'Heute' }),
            localeMessages('de', HY_SCHEDULER_VIEW_MESSAGES, { dayGridMonth: 'Monat' }),
            localeMessages('de', HY_SCHEDULER_CALENDAR_MESSAGES, {
              allDayText: 'Ganztägig',
              moreLinkHint: (count, digits) => `Weitere Termine (${digits.format(count)})`,
            }),
          ],
        }),
      ],
    });
    const { seen, loader } = capture();
    const { root, texts } = await render({ options: { allDayText: 'Den ganzen Tag' } }, loader);
    expect(texts).toEqual(['Previous', 'Heute', 'Next']);
    expect(root.querySelector('.view-select')?.textContent).toContain('Monat');
    expect(seen.at(-1)?.allDayText).toBe('Den ganzen Tag');
    const hint = seen.at(-1)?.moreLinkHint;
    expect(typeof hint === 'function' && hint.call({} as CalendarApi, 3)).toBe(
      'Weitere Termine (3)',
    );
  });
  it('keeps the English text and FullCalendar defaults by default', async () => {
    const { seen, loader } = capture();
    const { root, texts, names } = await render({}, loader);
    expect(texts).toEqual(['Previous', 'Today', 'Next']);
    expect(names).toEqual(['Previous calendar range', null, 'Next calendar range']);
    expect(root.querySelector('.view-control span')?.textContent).toBe('View');
    expect(root.querySelector('summary')?.textContent).toBe('Event summary');
    expect(root.querySelector('.agenda li')?.textContent).toBe('No events');
    const options = seen.at(-1)!;
    expect(options.locale).toBe('en');
    expect('allDayText' in options).toBe(false);
  });

  it('uses Persian text for the fa locale, inside the calendar too, and keeps explicit options', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa' })] });
    const { seen, loader } = capture();
    const { root, texts, names } = await render(
      { options: { allDayText: 'کل روز' }, emptyLabel: 'خالی' },
      loader,
    );
    expect(texts).toEqual(['قبلی', 'امروز', 'بعدی']);
    expect(names).toEqual(['بازهٔ قبلی تقویم', null, 'بازهٔ بعدی تقویم']);
    expect(root.querySelector('.view-control span')?.textContent).toBe('نما');
    expect(root.querySelector('summary')?.textContent).toBe('خلاصهٔ رویدادها');
    expect(root.querySelector('.agenda li')?.textContent).toBe('خالی');
    const options = seen.at(-1)!;
    expect(options.locale).toBe('fa');
    expect(options.allDayText).toBe('کل روز');
    expect(options.noEventsText).toBe('رویدادی برای نمایش وجود ندارد');
    expect((options.moreLinkText as (count: number) => string)(3)).toBe('۳ مورد دیگر');
    expect(options.timeHint).toBe('زمان');
    expect(options.eventHint).toBe('رویداد');
    expect(options.closeHint).toBe('بستن');
    expect(root.querySelector('.view-select .hy-select__value')?.textContent?.trim()).toBe('ماه');
  });

  it('keeps the text a FullCalendar locale pack defines and fills in the rest', async () => {
    const { seen, loader } = capture();
    await render(
      { locale: 'fa-IR', options: { locales: [{ code: 'fa', noEventsText: 'هیچ رویدادی' }] } },
      loader,
    );
    const options = seen.at(-1)!;
    expect(options.noEventsText).toBeUndefined();
    expect(options.timeHint).toBe('زمان');
    expect(options.closeHint).toBe('بستن');
  });

  it('lets explicit views, view label and button names win', async () => {
    const { root, texts, names } = await render({
      locale: 'fa',
      viewLabel: 'نمایش',
      views: [{ value: 'dayGridMonth', label: 'ماهانه' }],
      labels: { next: 'جلو', previousRange: 'ماه قبل' },
    });
    expect(root.querySelector('.view-control span')?.textContent).toBe('نمایش');
    expect(root.querySelector('.view-select .hy-select__value')?.textContent?.trim()).toBe(
      'ماهانه',
    );
    expect(texts).toEqual(['قبلی', 'امروز', 'جلو']);
    expect(names).toEqual(['ماه قبل', null, 'جلو']);
  });

  it('shows the loading text and names a replaced button by its new text', async () => {
    const { root, texts, names } = await render({ locale: 'fa', labels: { previous: 'عقب' } });
    expect(root.querySelector('[role="status"]')?.textContent).toBe('در حال بارگیری تقویم');
    expect(texts[0]).toBe('عقب');
    expect(names[0]).toBe('عقب');
  });

  it('localizes the load error and its retry button', async () => {
    const { root } = await render({ locale: 'fa' }, () => Promise.reject(new Error('offline')));
    const alert = root.querySelector('[role="alert"]')!;
    expect(alert.textContent?.trim()).toBe('تقویم بارگیری نشد. تلاش دوباره');
  });

  it.each(['', 'not a locale!'])('falls back to English for the locale %j', async (locale) => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale })] });
    const { seen, loader } = capture();
    const { texts } = await render({ locale }, loader);
    expect(texts[1]).toBe('Today');
    expect(seen.at(-1)!.locale).toBe('en');
  });

  it('uses the digits of the chosen locale inside the calendar', async () => {
    const { seen, loader } = capture();
    await render({ locale: 'fa-u-nu-latn' }, loader);
    expect((seen.at(-1)!.moreLinkText as (count: number) => string)(12)).toBe('12 مورد دیگر');
  });

  it('keeps the built-in text when the labels object is missing', async () => {
    const { texts } = await render({ labels: undefined });
    expect(texts).toEqual(['Previous', 'Today', 'Next']);
  });

  it('keeps the built-in text for a label that is undefined', async () => {
    const { texts } = await render({ labels: { today: undefined } });
    expect(texts).toEqual(['Previous', 'Today', 'Next']);
  });

  it('switches the calendar text at runtime and brings back the FullCalendar defaults', async () => {
    const { seen, loader } = capture();
    TestBed.configureTestingModule({
      providers: [{ provide: HY_SCHEDULER_LOADER, useValue: loader }],
    });
    const fixture = TestBed.createComponent(HyScheduler);
    fixture.componentRef.setInput('label', 'Team');
    await fixture.whenStable();
    await vi.waitFor(() => expect(seen.length).toBeGreaterThan(0));
    const locale = TestBed.inject(HyLocale);
    locale.setLocale('fa');
    await fixture.whenStable();
    expect(seen.at(-1)!.noEventsText).toBe('رویدادی برای نمایش وجود ندارد');
    locale.setLocale('en');
    await fixture.whenStable();
    expect('noEventsText' in seen.at(-1)!).toBe(false);
    expect(seen.at(-1)!.locale).toBe('en');
  });
});

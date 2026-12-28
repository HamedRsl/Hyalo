import { HyButton } from '@hyalo/angular/button';
import { HyIcon } from '@hyalo/angular/icon';
import { ChangeDetectionStrategy, Component, signal, computed, inject } from '@angular/core';
import { HyLocale, pickLocaleMessages } from '@hyalo/angular/core';
import { HyField } from '@hyalo/angular/field';
import { HyJalaliDateAdapter } from '@hyalo/angular/dates-jalali';
import {
  HyCalendar,
  HyDatePicker,
  HyDateRangePicker,
  type HyDate,
  type HyDateRange,
  type HyDateAdapter,
  HyGregorianDateAdapter,
} from '@hyalo/angular/dates-gregorian';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';
import { DocsImport } from '../shared/import';
import { EXAMPLE } from './examples/date-picker';
@Component({
  selector: 'docs-date-picker-page',
  imports: [
    HyButton,
    HyIcon,
    DocsPage,
    DocsExample,
    DocsImport,
    DocsApiTable,
    HyField,
    HyCalendar,
    HyDatePicker,
    HyDateRangePicker,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './date-picker.html',
})
export default class HyDatePickerPage {
  protected readonly demoLocale = inject(HyLocale).locale;
  protected readonly demoCalendar = computed(() =>
    pickLocaleMessages<HyDateAdapter<HyDate>>(
      { en: new HyGregorianDateAdapter(), fa: new HyJalaliDateAdapter() },
      this.demoLocale(),
    ),
  );
  protected readonly examples = [EXAMPLE] as const;
  protected readonly date = signal<HyDate | null>('2026-11-16');
  protected readonly appointmentStatus = signal('');
  protected readonly appointmentTouch = signal(false);
  protected readonly range = signal<HyDateRange | null>(null);
  protected readonly rows: readonly ApiRow[] = [
    {
      name: 'value',
      type: 'HyDate | null (HyDateRange | null on range picker)',
      default: 'null',
      description: 'Selected date or date range model.',
    },
    {
      name: 'adapter',
      type: 'HyDateAdapter<HyDate>',
      default: 'HyGregorianDateAdapter',
      description: 'Calendar system adapter (Gregorian or Jalali).',
    },
    { name: 'locale', type: 'string', description: 'Overrides the active Hyalo locale.' },
    {
      name: 'min / max',
      type: 'HyDate | null',
      description: 'Inclusive lower and upper date bounds.',
    },
    {
      name: 'referenceDate',
      type: 'HyDate',
      description: 'Anchor date used when opening an empty calendar.',
    },
    {
      name: 'isDateDisabled',
      type: '(date: HyDate) => boolean',
      description: 'Disables specific dates in the calendar grid.',
    },
    {
      name: 'validationError()',
      type: 'Signal<string | null>',
      description: 'Current parsing or availability validation message.',
    },
    {
      name: 'validationChange',
      type: 'output<string | null>',
      description: 'Emits when parsing or availability validation state changes.',
    },
  ];
  protected readonly outside = signal<'visible' | 'hidden' | 'disabled'>('disabled');
  protected readonly comparison: HyDateRange = { start: '2026-11-19', end: '2026-11-22' };
  protected readonly jalali = new HyJalaliDateAdapter();
}

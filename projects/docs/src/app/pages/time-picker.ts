import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { HyField } from '@hyalo/angular/field';
import { HyTimePicker } from '@hyalo/angular/time-picker';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';
import { DocsImport } from '../shared/import';
import { EXAMPLE } from './examples/time-picker';
@Component({
  selector: 'docs-time-picker-page',
  imports: [DocsPage, DocsExample, DocsImport, DocsApiTable, HyField, HyTimePicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './time-picker.html',
})
export default class HyTimePickerPage {
  protected readonly examples = [EXAMPLE] as const;
  protected readonly time = signal('10:30');
  protected readonly confirmedTime = signal('09:00');
  protected readonly slots = [
    { value: '09:00' },
    { value: '10:30' },
    { value: '12:00', disabled: true },
    { value: '14:00' },
  ];
  protected readonly rows: readonly ApiRow[] = [
    {
      name: 'value',
      type: 'string',
      default: "''",
      description: 'Selected wall time in HH:mm format.',
    },
    {
      name: 'slots',
      type: 'readonly HyTimeSlot[]',
      description: 'Optional visible appointment slots with per-slot disabled state.',
    },
    { name: 'min / max', type: 'string', description: 'Inclusive lower and upper time bounds.' },
    { name: 'step', type: 'number', description: 'Native input step interval in seconds.' },
    {
      name: 'confirmSelection',
      type: 'boolean',
      default: 'false',
      description: 'Holds draft changes until the user explicitly confirms.',
    },
    {
      name: 'footerTemplate',
      type: 'TemplateRef',
      description: 'Custom footer receiving the picker as implicit context and the current draft.',
    },
  ];
}

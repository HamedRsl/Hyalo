import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { HyField } from '@hyalo/angular/field';
import { HyOtp } from '@hyalo/angular/otp';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';
import { DocsImport } from '../shared/import';
import { EXAMPLE } from './examples/otp';
@Component({
  selector: 'docs-otp-page',
  imports: [DocsPage, DocsExample, DocsImport, DocsApiTable, HyField, HyOtp],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './otp.html',
})
export default class HyOtpPage {
  protected readonly examples = [EXAMPLE] as const;
  protected readonly pin = signal('');
  protected readonly result = signal('');
  protected readonly rows: readonly ApiRow[] = [
    {
      name: 'value',
      type: 'string',
      default: "''",
      description: 'Canonical digit string preserving leading zeros.',
    },
    {
      name: 'length',
      type: 'number',
      default: '6',
      description: 'Number of expected digits (1 to 12).',
    },
    {
      name: 'inputMode',
      type: "'single' | 'per-character'",
      default: "'single'",
      description: 'Single-input or per-character focus mode; both support full-code paste.',
    },
    {
      name: 'cellTemplate',
      type: 'TemplateRef',
      description: 'Custom template for decorative digit cells receiving the character and index.',
    },
    {
      name: 'complete',
      type: 'output<string>',
      description: 'Emits the full code once all slots are filled.',
    },
  ];
}

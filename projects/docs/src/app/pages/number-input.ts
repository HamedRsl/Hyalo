import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormField, form, min, validate } from '@angular/forms/signals';
import { HyField } from '@hyalo/angular/field';
import { HyNumberInput } from '@hyalo/angular/number-input';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';
import { DocsImport } from '../shared/import';
import { EXAMPLE } from './examples/number-input';
@Component({
  selector: 'docs-number-input-page',
  imports: [DocsPage, DocsExample, DocsImport, DocsApiTable, HyField, HyNumberInput, FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './number-input.html',
})
export default class HyNumberInputPage {
  protected readonly examples = [EXAMPLE] as const;
  protected readonly model = signal({ amount: 1250000 as number | null });
  protected readonly parseError = signal<string | null>(null);
  protected readonly f = form(this.model, (p) => {
    min(p.amount, 0);
    validate(p.amount, () => {
      const message = this.parseError();
      return message ? { kind: 'parse', message } : undefined;
    });
  });
  protected readonly rows: readonly ApiRow[] = [
    {
      name: 'value',
      type: 'number | null',
      default: 'null',
      description: 'Parsed numeric value model.',
    },
    {
      name: 'locale',
      type: 'string',
      description: 'Locale used for number formatting and parsing.',
    },
    {
      name: 'labels',
      type: 'Partial<HyNumberInputLabels>',
      description: 'Overrides increment, decrement, and validation labels.',
    },
    {
      name: 'currency',
      type: 'string',
      description: 'ISO 4217 currency code for currency formatting.',
    },
    { name: 'min / max', type: 'number', description: 'Inclusive lower and upper numeric bounds.' },
    {
      name: 'step',
      type: 'number',
      default: '1',
      description: 'Increment step for spinbutton controls.',
    },
    {
      name: 'validationError()',
      type: 'Signal<string | null>',
      description: 'Current parsing validation error message.',
    },
    {
      name: 'validationChange',
      type: 'output<string | null>',
      description: 'Emits when parsing validation state changes.',
    },
    {
      name: 'validationMessage',
      type: 'string',
      description: 'Custom message shown when input cannot be parsed.',
    },
  ];
}

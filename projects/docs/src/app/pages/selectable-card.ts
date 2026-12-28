import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { HyField } from '@hyalo/angular/field';
import { HySelectableCard, HySelectableCheckbox } from '@hyalo/angular/selectable-card';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';
import { DocsImport } from '../shared/import';
import { EXAMPLE } from './examples/selectable-card';
@Component({
  selector: 'docs-selectable-card-page',
  imports: [
    DocsPage,
    DocsExample,
    DocsImport,
    DocsApiTable,
    HyField,
    HySelectableCard,
    HySelectableCheckbox,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './selectable-card.html',
})
export default class HySelectableCardPage {
  protected readonly examples = [EXAMPLE] as const;
  protected readonly plan = signal('standard');
  protected readonly reminder = signal(true);
  protected readonly options = [
    { value: 'standard', label: 'Standard visit', description: '30 minutes' },
    { value: 'extended', label: 'Extended visit', description: '60 minutes' },
  ];
  protected readonly rows: readonly ApiRow[] = [
    {
      name: 'HySelectableCard.value',
      type: 'string',
      description: 'Selected card option value model.',
    },
    {
      name: 'HySelectableCard.options',
      type: 'readonly HyCardOption[]',
      description: 'Selectable radio card options with labels and descriptions.',
    },
    {
      name: 'HySelectableCheckbox.checked',
      type: 'boolean',
      default: 'false',
      description: 'Checked state model for checkbox-style selectable cards.',
    },
  ];
}

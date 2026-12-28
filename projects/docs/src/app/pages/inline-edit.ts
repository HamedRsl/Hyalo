import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { HyField } from '@hyalo/angular/field';
import { HyInlineEdit } from '@hyalo/angular/inline-edit';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';
import { DocsImport } from '../shared/import';
import { EXAMPLE } from './examples/inline-edit';
@Component({
  selector: 'docs-inline-edit-page',
  imports: [DocsPage, DocsExample, DocsImport, DocsApiTable, HyField, HyInlineEdit],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './inline-edit.html',
})
export default class HyInlineEditPage {
  protected readonly examples = [EXAMPLE] as const;
  protected readonly title = signal('Design consultation');
  protected readonly notes = signal('Bring your project brief.');
  protected readonly validate = (value: string): string | undefined =>
    value.trim().length < 3 ? 'Use at least three characters.' : undefined;
  protected readonly rows: readonly ApiRow[] = [
    { name: 'value', type: 'string', default: "''", description: 'Committed text value model.' },
    {
      name: 'multiline',
      type: 'boolean',
      default: 'false',
      description: 'Uses a textarea instead of a single-line input while editing.',
    },
    { name: 'placeholder', type: 'string', description: 'Placeholder shown when value is empty.' },
    { name: 'locale', type: 'string', description: 'Overrides the active Hyalo locale.' },
    {
      name: 'labels',
      type: 'Partial<HyInlineEditLabels>',
      description: 'Overrides edit, save, and cancel action labels.',
    },
    {
      name: 'validate',
      type: '(draft: string) => string | undefined',
      description: 'Returns an error message to block saving an invalid draft.',
    },
    {
      name: 'saved',
      type: 'output<string>',
      description: 'Emits the committed value when the user saves.',
    },
  ];
}

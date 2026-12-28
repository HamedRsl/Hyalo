import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HyLocale, pickLocaleMessages } from '@hyalo/angular/core';
import { HyField } from '@hyalo/angular/field';
import { HySearchField } from '@hyalo/angular/search-field';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';
import { DocsImport } from '../shared/import';
import { EXAMPLE } from './examples/search-field';
@Component({
  selector: 'docs-search-field-page',
  imports: [DocsPage, DocsExample, DocsImport, DocsApiTable, HyField, HySearchField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './search-field.html',
})
export default class HySearchFieldPage {
  protected readonly examples = [EXAMPLE] as const;
  protected readonly query = signal('');
  private readonly locale = inject(HyLocale).locale;
  protected readonly demoText = computed(() =>
    pickLocaleMessages(
      {
        en: {
          label: 'Search projects',
          placeholder: 'Project name',
          idle: 'All projects',
          prefix: 'Searching for: ',
        },
        fa: {
          label: 'جست‌وجوی پروژه‌ها',
          placeholder: 'نام پروژه',
          idle: 'همهٔ پروژه‌ها',
          prefix: 'جست‌وجو برای: ',
        },
      },
      this.locale(),
    ),
  );
  protected readonly rows: readonly ApiRow[] = [
    { name: 'value', type: 'string', default: "''", description: 'Current search query model.' },
    { name: 'placeholder', type: 'string', description: 'Input placeholder text.' },
    {
      name: 'loading',
      type: 'boolean',
      default: 'false',
      description: 'Shows loading feedback while a search request is in flight.',
    },
    { name: 'locale', type: 'string', description: 'Overrides the active Hyalo locale.' },
    {
      name: 'labels',
      type: 'Partial<HySearchFieldLabels>',
      description: 'Overrides clear button and searching status labels.',
    },
    {
      name: 'submitted',
      type: 'output<string>',
      description: 'Emits when the user submits or clears the search query.',
    },
  ];
}

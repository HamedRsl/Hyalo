import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HyLocale, normalizeSearch, pickLocaleMessages } from '@hyalo/angular/core';
import { Overlay, type ConnectedPosition } from '@angular/cdk/overlay';
import { HyField } from '@hyalo/angular/field';
import { HyMultiSelect } from '@hyalo/angular/multi-select';
import type { HyOptionPageLoader } from '@hyalo/angular/combobox';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';
import { DocsImport } from '../shared/import';
import { EXAMPLES } from './examples/multi-select';
@Component({
  selector: 'docs-multi-select-page',
  imports: [DocsPage, DocsExample, DocsImport, DocsApiTable, HyField, HyMultiSelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './multi-select.html',
})
export default class HyMultiSelectPage {
  protected readonly examples = EXAMPLES;
  protected readonly popupPosition: ConnectedPosition[] = [
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom' },
  ];
  protected readonly popupStatus = signal('Popup idle');
  protected readonly popupScroll = inject(Overlay).scrollStrategies.noop();
  protected readonly remoteTeams = signal<readonly string[]>([]);
  protected readonly loadTeams: HyOptionPageLoader<string> = async ({
    query,
    offset,
    limit,
    signal,
  }) => {
    await new Promise<void>((resolve) => setTimeout(resolve, 150));
    signal.throwIfAborted();
    const locale = this.locale();
    const search = normalizeSearch(query, locale);
    const matching = this.options().filter((team) =>
      normalizeSearch(team.label, locale).includes(search),
    );
    return {
      options: matching.slice(offset, offset + limit),
      hasMore: offset + limit < matching.length,
    };
  };
  protected readonly values = signal<readonly string[]>(['design']);
  private readonly locale = inject(HyLocale).locale;
  protected readonly options = computed(() =>
    pickLocaleMessages(
      {
        en: [
          { value: 'design', label: 'Design' },
          { value: 'engineering', label: 'Engineering' },
          { value: 'research', label: 'Research' },
          { value: 'legal', label: 'Legal', disabled: true },
        ],
        fa: [
          { value: 'design', label: 'طراحی' },
          { value: 'engineering', label: 'مهندسی' },
          { value: 'research', label: 'پژوهش' },
          { value: 'legal', label: 'حقوقی', disabled: true },
        ],
      },
      this.locale(),
    ),
  );
  protected readonly rows: readonly ApiRow[] = [
    {
      name: 'value',
      type: 'readonly T[]',
      default: '[]',
      description: 'Immutable selection model.',
    },
    {
      name: 'options',
      type: 'readonly HySelectOption<T>[]',
      default: '[]',
      description: 'Local option list.',
    },
    {
      name: 'loadOptions',
      type: '(query: string, signal: AbortSignal) => Promise<readonly HySelectOption<T>[]>',
      description: 'Async search loader with AbortSignal cancellation.',
    },
    {
      name: 'loadPage',
      type: 'HyOptionPageLoader<T>',
      description: 'Paginated remote option loader.',
    },
    { name: 'pageSize', type: 'number', description: 'Number of items requested per page.' },
    { name: 'loadMore()', type: '() => void', description: 'Requests the next option page.' },
    { name: 'loadMoreLabel', type: 'string', description: 'Label for the load-more action.' },
    { name: 'placeholder', type: 'string', description: 'Search input placeholder text.' },
    { name: 'locale', type: 'string', description: 'Overrides the active Hyalo locale.' },
  ];
}

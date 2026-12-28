import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { HyLocale, normalizeSearch, pickLocaleMessages } from '@hyalo/angular/core';
import { Overlay, type ConnectedPosition } from '@angular/cdk/overlay';
import { HyField } from '@hyalo/angular/field';
import { HyCombobox, type HyOptionLoader } from '@hyalo/angular/combobox';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';
import { DocsImport } from '../shared/import';
import { EXAMPLES } from './examples/combobox';
@Component({
  selector: 'docs-combobox-page',
  imports: [DocsPage, DocsExample, DocsImport, DocsApiTable, HyField, HyCombobox],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './combobox.html',
})
export default class HyComboboxPage {
  protected readonly popupPosition: ConnectedPosition[] = [
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom' },
  ];
  protected readonly popupStatus = signal('Popup idle');
  protected readonly popupScroll = inject(Overlay).scrollStrategies.noop();
  protected readonly examples = EXAMPLES;
  protected readonly value = signal<string | null>(null);
  protected readonly remoteCity = signal<string | null>(null);
  protected readonly loadCities: HyOptionLoader<string> = async (query, signal) => {
    await new Promise<void>((resolve) => setTimeout(resolve, 280));
    signal.throwIfAborted();
    if (query.toLowerCase() === 'unavailable') throw new Error('Search unavailable');
    const locale = this.locale();
    const search = normalizeSearch(query, locale);
    return this.options().filter((city) => normalizeSearch(city.label, locale).includes(search));
  };
  private readonly locale = inject(HyLocale).locale;
  protected readonly options = computed(() =>
    pickLocaleMessages(
      {
        en: [
          { value: 'tehran', label: 'Tehran' },
          { value: 'shiraz', label: 'Shiraz' },
          { value: 'isfahan', label: 'Isfahan' },
          { value: 'tabriz', label: 'Tabriz', disabled: true },
        ],
        fa: [
          { value: 'tehran', label: 'تهران' },
          { value: 'shiraz', label: 'شیراز' },
          { value: 'isfahan', label: 'اصفهان' },
          { value: 'tabriz', label: 'تبریز', disabled: true },
        ],
      },
      this.locale(),
    ),
  );
  protected readonly rows: readonly ApiRow[] = [
    { name: 'value', type: 'T | null', default: 'null', description: 'Selected value model.' },
    {
      name: 'options',
      type: 'readonly HySelectOption<T>[]',
      default: '[]',
      description: 'Local option list filtered by normalized text.',
    },
    {
      name: 'loadOptions',
      type: '(query: string, signal: AbortSignal) => Promise<readonly HySelectOption<T>[]>',
      description: 'Async option loader with cancellation via AbortSignal.',
    },
    {
      name: 'minQueryLength',
      type: 'number',
      default: '0',
      description: 'Minimum query length before calling loadOptions.',
    },
    {
      name: 'debounce',
      type: 'number',
      default: '0',
      description: 'Delay in milliseconds before invoking loadOptions.',
    },
    {
      name: 'clearable',
      type: 'boolean',
      default: 'false',
      description: 'Shows an accessible clear button when a value is selected.',
    },
    {
      name: 'clearLabel',
      type: 'string',
      description: 'Accessible label for the clear button.',
    },
    { name: 'placeholder', type: 'string', description: 'Input placeholder text.' },
    { name: 'locale', type: 'string', description: 'Overrides the active Hyalo locale.' },
    {
      name: 'valueCommitted',
      type: 'output<T | null>',
      description: 'Emits when the user commits a selection or clears the value.',
    },
    {
      name: 'panelAttached / panelDetached',
      type: 'output<void>',
      description: 'Lifecycle events when the popup mounts or unmounts.',
    },
    { name: 'clear()', type: '() => void', description: 'Clears the current selection.' },
  ];
}

import { Combobox, ComboboxPopup, ComboboxWidget } from '@angular/aria/combobox';
import { Listbox, Option } from '@angular/aria/listbox';
import { Dialog, DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  Injectable,
  Injector,
  DestroyRef,
  ElementRef,
  effect,
  computed,
  inject,
  runInInjectionContext,
  signal,
} from '@angular/core';
import {
  definedLabels,
  HyLocale,
  type HyLocaleMessages,
  injectId,
  normalizeSearch,
  ɵinjectLocaleMessages,
  ɵkeepQuickKeys,
  resolveLocale,
} from '@hyalo/angular/core';
export interface HyCommandItem<T = unknown> {
  readonly id: string;
  readonly label: string;
  readonly value: T;
  readonly description?: string;
  readonly keywords?: readonly string[];
  readonly group?: string;
  readonly shortcut?: string;
  readonly disabled?: boolean;
  readonly children?: readonly HyCommandItem<T>[];
}
/** Built-in text of the command palette. Pass any subset to `labels` to replace it. */
export interface HyCommandLabels {
  /** Accessible name of the dialog. */
  readonly palette: string;
  /** Accessible name of the search box. */
  readonly search: string;
  /** Accessible name of the result list. */
  readonly list: string;
  /** Accessible name of the close button. */
  readonly close: string;
  /** Status text with the number of results. Runs during rendering and must not throw. */
  readonly results: (count: number) => string;
  /** Status text when only the first results are shown. Runs during rendering and must not throw. */
  readonly truncated: (shown: number) => string;
}
interface CommandMessages extends HyCommandLabels {
  readonly placeholder: string;
  readonly emptyLabel: string;
  readonly backLabel: string;
  readonly loadingLabel: string;
  readonly errorLabel: string;
}
type CommandPack = Omit<CommandMessages, 'results' | 'truncated'> & {
  readonly results: (count: number, digits: Intl.NumberFormat) => string;
  readonly truncated: (shown: number, digits: Intl.NumberFormat) => string;
};

/** Text and count formatters used by the command palette. */
export const HY_COMMAND_MESSAGES: HyLocaleMessages<CommandPack> = {
  en: {
    palette: 'Command palette',
    search: 'Command search',
    list: 'Commands',
    close: 'Close command palette',
    results: (count) => `${count} results`,
    truncated: (shown) => `showing the first ${shown}`,
    placeholder: 'Search pages and actions',
    emptyLabel: 'No matching commands',
    backLabel: 'Back',
    loadingLabel: 'Loading commands',
    errorLabel: 'Could not load commands',
  },
  fa: {
    palette: 'فهرست فرمان‌ها',
    search: 'جست‌وجوی فرمان',
    list: 'فرمان‌ها',
    close: 'بستن فهرست فرمان‌ها',
    results: (count, digits) => `${digits.format(count)} نتیجه`,
    truncated: (shown, digits) => `نمایش ${digits.format(shown)} مورد اول`,
    placeholder: 'جست‌وجوی صفحه‌ها و کارها',
    emptyLabel: 'فرمانی پیدا نشد',
    backLabel: 'بازگشت',
    loadingLabel: 'در حال بارگیری فرمان‌ها',
    errorLabel: 'فرمان‌ها بارگیری نشدند',
  },
};
/** Merges the localized text with the config. A `label` names the dialog, search box and list unless `labels` names one of them. */
function commandText(config: HyCommandConfig, pack: CommandPack, locale: string): CommandMessages {
  const digits = new Intl.NumberFormat(locale);
  const labels = definedLabels(config.labels ?? {});
  const messages = { ...pack, ...labels };
  return {
    ...messages,
    palette: labels.palette ?? config.label ?? pack.palette,
    search: labels.search ?? config.label ?? pack.search,
    list: labels.list ?? config.label ?? pack.list,
    results: labels.results ?? ((count) => pack.results(count, digits)),
    truncated: labels.truncated ?? ((shown) => pack.truncated(shown, digits)),
    placeholder: config.placeholder ?? messages.placeholder,
    emptyLabel: config.emptyLabel ?? messages.emptyLabel,
    backLabel: config.backLabel ?? messages.backLabel,
    loadingLabel: config.loadingLabel ?? messages.loadingLabel,
    errorLabel: config.errorLabel ?? messages.errorLabel,
  };
}
export interface HyCommandConfig<T = unknown> {
  readonly items: readonly HyCommandItem<T>[];
  /** Defaults to the Hyalo locale. */
  readonly locale?: string;
  /** Replaces any of the built-in text. */
  readonly labels?: Partial<HyCommandLabels>;
  readonly label?: string;
  readonly placeholder?: string;
  readonly emptyLabel?: string;
  readonly backLabel?: string;
  readonly loadingLabel?: string;
  readonly errorLabel?: string;
  readonly loadItems?: (query: string, signal: AbortSignal) => Promise<readonly HyCommandItem<T>[]>;
}
@Component({
  selector: 'hy-command-panel',
  imports: [Combobox, ComboboxPopup, ComboboxWidget, Listbox, Option],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './command.html',
  styleUrl: './command.css',
})
export class HyCommandPanel {
  protected readonly data = inject(DIALOG_DATA) as HyCommandConfig;
  private readonly ref = inject<DialogRef<HyCommandItem>>(DialogRef);
  protected readonly id = injectId('command');
  private readonly globalLocale = inject(HyLocale);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly pack = ɵinjectLocaleMessages(HY_COMMAND_MESSAGES, () => this.data.locale);
  protected readonly text = computed(() =>
    commandText(
      this.data,
      this.pack(),
      resolveLocale(this.data.locale || this.globalLocale.locale()),
    ),
  );
  protected readonly query = signal('');
  protected readonly pages = signal<readonly (readonly HyCommandItem[])[]>([]);
  private readonly remote = signal<readonly HyCommandItem[]>([]);
  protected readonly loading = signal(false);
  protected readonly failed = signal(false);
  constructor() {
    ɵkeepQuickKeys(this.host);
    // The dialog's name follows the locale while it is open, like the search box and list inside it.
    // The CDK container keeps the name it was opened with, so the new name is written to its element.
    afterRenderEffect(() => {
      const name = this.text().palette;
      this.host.closest('[role="dialog"]')?.setAttribute('aria-label', name);
    });
    let generation = 0;
    let controller: AbortController | undefined;
    inject(DestroyRef).onDestroy(() => {
      generation++;
      controller?.abort();
    });
    effect((onCleanup) => {
      const query = this.query(),
        pages = this.pages(),
        load = this.data.loadItems;
      if (!load || pages.length) return;
      const request = ++generation;
      controller = new AbortController();
      const active = controller;
      onCleanup(() => active.abort());
      this.loading.set(true);
      this.failed.set(false);
      this.remote.set([]);
      void Promise.resolve()
        .then(() => load(query, active.signal))
        .then(
          (items) => {
            if (active.signal.aborted || generation !== request) return;
            this.remote.set(items);
            this.loading.set(false);
          },
          () => {
            if (active.signal.aborted || generation !== request) return;
            this.failed.set(true);
            this.loading.set(false);
          },
        );
    });
  }
  private readonly indexed = computed(() => {
    const pages = this.pages();
    const items = pages.at(-1) ?? (this.data.loadItems ? this.remote() : this.data.items);
    return items.map((item) => ({
      item,
      text: normalizeSearch([item.label, item.description, ...(item.keywords ?? [])].join(' ')),
    }));
  });
  protected readonly matches = computed(() => {
    const words = normalizeSearch(this.query()).split(/\s+/).filter(Boolean);
    return this.indexed()
      .filter((entry) => words.every((word) => entry.text.includes(word)))
      .map((entry) => entry.item);
  });
  protected readonly results = computed(() => this.matches().slice(0, 50));
  protected readonly selected = signal<HyCommandItem[]>([]);
  protected pick(values: readonly HyCommandItem[]): void {
    const item = values[values.length - 1];
    if (item) this.choose(item);
  }
  protected search(event: Event): void {
    this.query.set((event.target as HTMLInputElement).value);
  }
  protected choose(item: HyCommandItem): void {
    if (item.disabled) return;
    const children = item.children;
    if (children) {
      this.pages.update((pages) => [...pages, children]);
      this.query.set('');
      this.selected.set([]);
    } else this.ref.close(item);
  }
  protected back(): void {
    this.pages.update((pages) => pages.slice(0, -1));
    this.query.set('');
    this.selected.set([]);
  }
  protected dismiss(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.close();
  }
  protected close(): void {
    this.ref.close();
  }
}

@Injectable({ providedIn: 'root' })
export class HyCommand {
  private readonly dialog = inject(Dialog);
  private readonly injector = inject(Injector);
  open<T>(config: HyCommandConfig<T>): DialogRef<HyCommandItem<T>> {
    const messages = runInInjectionContext(this.injector, () =>
      ɵinjectLocaleMessages(HY_COMMAND_MESSAGES, () => config.locale),
    );
    return this.dialog.open<HyCommandItem<T>>(HyCommandPanel, {
      data: config,
      ariaLabel: config.labels?.palette ?? config.label ?? messages().palette,
      autoFocus: 'input',
      restoreFocus: true,
      width: '36rem',
      maxWidth: 'calc(100vw - 2rem)',
      maxHeight: 'calc(100dvh - 2rem)',
    });
  }
}

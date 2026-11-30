import { ChangeDetectionStrategy, Component, computed, inject, input, model, output } from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';
import { HyLocale, pickLocaleMessages } from '@hyalo/angular/core';
import { HyValueControl } from '@hyalo/angular/field';

/** Built-in text of the search field. Pass any subset to `labels` to replace it. */
export interface HySearchFieldLabels {
  readonly clear: string;
  readonly clearLabel: string;
  readonly searching: string;
}

interface SearchFieldMessages extends HySearchFieldLabels {
  readonly placeholder: string;
}

const SEARCH_FIELD_MESSAGES = {
  en: {
    placeholder: 'Search',
    clear: 'Clear',
    clearLabel: 'Clear search',
    searching: 'Searching',
  },
  fa: {
    placeholder: 'جست‌وجو',
    clear: 'پاک کردن',
    clearLabel: 'پاک کردن جست‌وجو',
    searching: 'در حال جست‌وجو',
  },
} satisfies Record<string, SearchFieldMessages>;

@Component({
  selector: 'hy-search-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(focusout)': 'leave($event)' },
  templateUrl: './search-field.html',
  styleUrl: './search-field.css',
})
export class HySearchField extends HyValueControl implements FormValueControl<string> {
  readonly value = model('');
  /** Defaults to the localized "Search". */
  readonly placeholder = input<string>();
  readonly loading = input(false);
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  readonly labels = input<Partial<HySearchFieldLabels>>({});
  readonly submitted = output<string>();
  private readonly globalLocale = inject(HyLocale);
  private readonly messages = computed(() =>
    pickLocaleMessages(SEARCH_FIELD_MESSAGES, this.locale() || this.globalLocale.locale()),
  );
  protected readonly text = computed(() => ({ ...this.messages(), ...this.labels() }));
  /** A custom visible clear text is also the accessible name unless clearLabel is set. */
  protected readonly clearName = computed(
    () => this.labels().clearLabel ?? this.labels().clear ?? this.messages().clearLabel,
  );
  protected readonly effectivePlaceholder = computed(
    () => this.placeholder() ?? this.messages().placeholder,
  );
  protected submit(event: Event): void {
    if (this.effectiveDisabled() || ('isComposing' in event && event.isComposing)) return;
    this.submitted.emit(this.value());
  }
  protected update(event: Event): void {
    if (this.blocked() || ('isComposing' in event && event.isComposing)) return;
    this.value.set((event.target as HTMLInputElement).value);
  }
  protected clear(): void {
    if (!this.blocked()) {
      this.value.set('');
      this.submitted.emit('');
      this.focus();
    }
  }
}

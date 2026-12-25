import {
  ChangeDetectionStrategy,
  Component,
  computed,
  afterRenderEffect,
  effect,
  input,
  model,
  output,
  linkedSignal,
} from '@angular/core';
import type { InputSignal } from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';
import { ɵHY_FORMS_CONTROL, HyValueControl } from '@hyalo/angular/field';
import {
  definedLabels,
  parseLocaleNumber,
  ɵinjectLocaleMessages,
  resolveLocale,
} from '@hyalo/angular/core';

/** Built-in text of the number input. Pass any subset to `labels` to replace it. */
export interface HyNumberInputLabels {
  readonly decrease: string;
  readonly increase: string;
}

type CurrencyDisplay = 'symbol' | 'narrowSymbol' | 'code' | 'name';

interface NumberInputMessages extends HyNumberInputLabels {
  readonly validationMessage: string;
}

export const HY_NUMBER_INPUT_MESSAGES = {
  en: {
    decrease: 'Decrease value',
    increase: 'Increase value',
    validationMessage: 'Enter a valid number within the allowed range.',
  },
  fa: {
    decrease: 'کاهش مقدار',
    increase: 'افزایش مقدار',
    validationMessage: 'یک عدد معتبر در بازهٔ مجاز وارد کنید.',
  },
} satisfies Record<string, NumberInputMessages>;

@Component({
  selector: 'hy-number-input',
  providers: [{ provide: ɵHY_FORMS_CONTROL, useExisting: HyNumberInput }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(focusout)': 'leave($event)', '[attr.data-buttons]': 'buttonLayout()' },
  templateUrl: './number-input.html',
  styleUrls: ['../internal/form-control-base.css', './number-input.css'],
})
export class HyNumberInput extends HyValueControl implements FormValueControl<number | null> {
  readonly value = model<number | null>(null);
  readonly ɵformNullValue = null;
  /** Formats numbers and picks the text. Without it, numbers stay English and the text follows the Hyalo locale. */
  readonly locale = input<string>();
  /** Replaces the accessible names of the decrease and increase buttons. */
  readonly labels = input<Partial<HyNumberInputLabels>>({});
  /** Numbers keep the English format when the locale is not set, blank or invalid. */
  private readonly numberLocale = computed(() => resolveLocale(this.locale()));
  private readonly messages = ɵinjectLocaleMessages(HY_NUMBER_INPUT_MESSAGES, () => this.locale());
  protected readonly text = computed(() => ({
    ...this.messages(),
    ...definedLabels(this.labels()),
  }));
  readonly currency = input<string>();
  readonly min = input<number>();
  readonly max = input<number>();
  readonly step = input(1);
  readonly formatOptions = input<Intl.NumberFormatOptions>({});
  readonly useGrouping = input(true);
  readonly precision = input<number>();
  readonly parser = input<(text: string) => number | undefined>();
  readonly formatter = input<(value: number) => string>();
  readonly buttonLayout = input<'horizontal' | 'stacked' | 'hidden'>('horizontal');
  readonly stepMode = input<'add' | 'snap'>('add');
  readonly stepped = output<{ value: number; direction: number }>();
  readonly currencyDisplay: InputSignal<CurrencyDisplay> = input<CurrencyDisplay>('symbol');
  protected readonly formatted = computed(() =>
    this.value() === null
      ? ''
      : (this.formatter()?.(this.value() as number) ??
        new Intl.NumberFormat(this.numberLocale(), {
          maximumFractionDigits: this.precision() ?? 12,
          useGrouping: this.useGrouping(),
          ...this.formatOptions(),
        }).format(this.value() as number)),
  );
  protected readonly draft = linkedSignal(() => this.formatted());
  protected readonly parseError = linkedSignal(() => {
    this.value();
    return false;
  });
  /** Defaults to the localized "Enter a valid number within the allowed range." */
  readonly validationMessage = input<string>();
  readonly validationError = computed(() =>
    this.parseError() ? (this.validationMessage() ?? this.messages().validationMessage) : null,
  );
  readonly validationChange = output<string | null>();
  constructor() {
    super();
    effect(() => this.validationChange.emit(this.validationError()));
    afterRenderEffect(() =>
      this.element
        .querySelector<HTMLInputElement>('input')
        ?.setCustomValidity(this.validationError() ?? ''),
    );
  }
  protected readonly currencyLabel = computed(() =>
    this.currency()
      ? new Intl.NumberFormat(this.numberLocale(), {
          style: 'currency',
          currency: this.currency(),
          currencyDisplay: this.currencyDisplay(),
        })
          .formatToParts(0)
          .find((p) => p.type === 'currency')?.value
      : '',
  );
  protected update(event: Event): void {
    if (this.blocked() || ('isComposing' in event && event.isComposing)) return;
    const text = (event.target as HTMLInputElement).value;
    const parser = this.parser();
    const number = !text.trim()
      ? undefined
      : parser
        ? parser(text)
        : parseLocaleNumber(text, this.numberLocale());
    const bad =
      !!text.trim() &&
      (number === undefined ||
        !Number.isFinite(number) ||
        number < (this.min() ?? -Infinity) ||
        number > (this.max() ?? Infinity));
    const precision = this.precision();
    const rounded =
      number === undefined
        ? null
        : precision === undefined
          ? number
          : Number(
              number.toFixed(
                Number.isFinite(precision) ? Math.min(20, Math.max(0, precision)) : 12,
              ),
            );
    this.value.set(
      bad || rounded === null
        ? null
        : Math.min(this.max() ?? Infinity, Math.max(this.min() ?? -Infinity, rounded)),
    );
    this.parseError.set(bad);
    this.draft.set(text);
    (event.target as HTMLInputElement).setCustomValidity(this.validationError() ?? '');
  }
  protected spin(direction: number): void {
    if (this.blocked()) return;
    const step = this.step();
    if (!Number.isFinite(step) || step <= 0) return;
    const base = this.value() ?? 0;
    const stepped =
      this.stepMode() === 'snap'
        ? (Math.round((base - (this.min() ?? 0)) / step) + direction) * step + (this.min() ?? 0)
        : base + direction * step;
    const next = Math.min(
      this.max() ?? Infinity,
      Math.max(
        this.min() ?? -Infinity,
        Number(stepped.toFixed(Math.min(20, Math.max(0, this.precision() ?? 12)))),
      ),
    );
    // A finite step can still overflow when added to a large finite number.
    if (!Number.isFinite(next) || next === this.value()) return;
    this.value.set(next);
    this.draft.set(this.formatted());
    this.parseError.set(false);
    this.stepped.emit({ value: next, direction });
  }
  protected arrows(event: KeyboardEvent): void {
    if (event.isComposing || event.defaultPrevented || this.blocked()) return;
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    this.spin(event.key === 'ArrowUp' ? 1 : -1);
  }
  /** @internal Clear transient display state after a programmatic classic form write. */
  ɵafterClassicWrite(): void {
    this.reset();
  }
  reset(): void {
    this.parseError.set(false);
    this.draft.set(this.formatted());
  }
}

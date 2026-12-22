import {
  TemplateRef,
  output,
  signal,
  ChangeDetectionStrategy,
  Component,
  booleanAttribute,
  computed,
  input,
  inject,
  model,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import type { FormValueControl } from '@angular/forms/signals';
import { HyValueControl } from '@hyalo/angular/field';
import { HyLocale, resolveLocale, ɵinjectLocaleMessages } from '@hyalo/angular/core';

export const HY_RATING_MESSAGES = {
  en: {
    rating: 'Rating',
    choice: (value: string, maximum: string) => value + ' out of ' + maximum,
  },
  fa: {
    rating: 'امتیاز',
    choice: (value: string, maximum: string) => value + ' از ' + maximum,
  },
};

@Component({
  selector: 'hy-rating',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(focusout)': 'leave($event)' },
  templateUrl: './rating.html',
  styleUrls: ['../internal/form-control-base.css', './rating.css'],
})
export class HyRating extends HyValueControl implements FormValueControl<number> {
  readonly value = model(0);
  readonly orientation = input<'horizontal' | 'vertical'>('horizontal');
  readonly glyph = input<string>();
  readonly tooltipFormatter = input<(value: number) => string>(String);
  readonly iconTemplate =
    input<TemplateRef<{ $implicit: number; selected: boolean; preview: boolean }>>();
  readonly previewChanged = output<number | null>();
  protected readonly previewValue = signal<number | null>(null);
  protected preview(value: number | null): void {
    if (this.blocked()) return;
    this.previewValue.set(value);
    this.previewChanged.emit(value);
  }
  readonly max = input<number | undefined>(5);
  /** Increment between choices, from 0.1 to 1. */
  readonly step = input(1);
  readonly clearable = input(false, { transform: booleanAttribute });
  readonly locale = input<string>();
  private readonly globalLocale = inject(HyLocale);
  private readonly effectiveLocale = computed(() =>
    resolveLocale(this.locale() || this.globalLocale.locale()),
  );
  protected readonly text = ɵinjectLocaleMessages(HY_RATING_MESSAGES, () => this.effectiveLocale());
  protected readonly maximum = computed(() =>
    Math.min(10, Math.max(1, Math.floor(this.max() ?? 5) || 5)),
  );
  protected readonly maximumText = computed(() =>
    new Intl.NumberFormat(this.effectiveLocale()).format(this.maximum()),
  );
  protected readonly choices = computed(() => {
    const maximum = this.maximum();
    const step = Number.isFinite(this.step()) ? Math.min(1, Math.max(0.1, this.step())) : 1;
    const format = new Intl.NumberFormat(this.effectiveLocale());
    return Array.from({ length: Math.ceil(maximum / step) }, (_, i) => {
      const value = Math.min(maximum, Number(((i + 1) * step).toFixed(3)));
      return { value, text: format.format(value) };
    }).filter((choice, i, choices) => choice.value !== choices[i - 1]?.value);
  });
  protected choose(event: Event): void {
    if (!this.blocked()) this.value.set(Number((event.target as HTMLInputElement).value));
  }
  protected clearChoice(event: MouseEvent, choice: number): void {
    if (this.blocked() || !this.clearable() || this.value() !== choice) return;
    event.preventDefault();
    this.value.set(0);
  }
}

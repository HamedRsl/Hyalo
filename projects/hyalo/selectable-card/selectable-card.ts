import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';
import { ɵHY_FORMS_CONTROL, HyValueControl } from '@hyalo/angular/field';
import { ɵinjectLocaleMessages } from '@hyalo/angular/core';

export const HY_SELECTABLE_CARD_MESSAGES = {
  en: {
    label: 'Choose an option',
  },
  fa: {
    label: 'یک گزینه انتخاب کنید',
  },
};

@Component({
  selector: 'hy-selectable-card',
  providers: [{ provide: ɵHY_FORMS_CONTROL, useExisting: HySelectableCard }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(focusout)': 'leave($event)', '[attr.data-size]': 'size()' },
  templateUrl: './selectable-card.html',
  styleUrls: ['../internal/form-control-base.css', './selectable-card.css'],
})
export class HySelectableCard extends HyValueControl implements FormValueControl<string> {
  protected readonly messages = ɵinjectLocaleMessages(HY_SELECTABLE_CARD_MESSAGES);
  readonly value = model('');
  readonly size = input<'sm' | 'md' | 'lg'>('md');
  readonly options = input.required<
    readonly {
      readonly value: string;
      readonly label: string;
      readonly description?: string;
      readonly disabled?: boolean;
    }[]
  >();
  override focus(): void {
    const selected = this.element.querySelector<HTMLInputElement>('input:checked:not(:disabled)');
    const first = this.element.querySelector<HTMLInputElement>('input:not(:disabled)');
    (selected ?? first)?.focus();
  }
  protected choose(event: Event): void {
    if (!this.blocked()) this.value.set((event.target as HTMLInputElement).value);
  }
}

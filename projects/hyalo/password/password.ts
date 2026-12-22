import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  input,
  model,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

export type HyPasswordStrength = 'empty' | 'short' | 'variety' | 'stronger';
export interface HyPasswordStrengthContext {
  readonly $implicit: string;
  readonly value: string;
  readonly level: HyPasswordStrength;
}
export interface HyPasswordVisibilityContext {
  readonly $implicit: boolean;
}
import { ɵinjectLocaleMessages } from '@hyalo/angular/core';
import type { FormValueControl } from '@angular/forms/signals';
import { ɵHY_FORMS_CONTROL, HyValueControl } from '@hyalo/angular/field';

/** @deprecated Use hyInput with hyPassword and a field action instead. */
export const HY_PASSWORD_MESSAGES = {
  en: {
    showLabel: 'Show password',
    hideLabel: 'Hide password',
    strengthPrefix: 'Strength estimate:',
    strengthDisclaimer: 'This is not a security guarantee.',
    show: 'Show',
    hide: 'Hide',
    empty: 'No password entered',
    short: 'Too short',
    variety: 'Add variety',
    stronger: 'Stronger',
  },
  fa: {
    showLabel: 'نمایش رمز عبور',
    hideLabel: 'پنهان کردن رمز عبور',
    strengthPrefix: 'قدرت تقریبی رمز عبور:',
    strengthDisclaimer: 'این برآورد امنیت رمز عبور را تضمین نمی‌کند.',
    show: 'نمایش',
    hide: 'پنهان کردن',
    empty: 'رمز عبور وارد نشده است',
    short: 'خیلی کوتاه',
    variety: 'از نویسه‌های متنوع‌تری استفاده کنید',
    stronger: 'قوی‌تر',
  },
};

/** @deprecated Use hyInput with hyPassword and a field action instead. */
@Component({
  selector: 'hy-password',
  providers: [{ provide: ɵHY_FORMS_CONTROL, useExisting: HyPassword }],
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(focusout)': 'leave($event)' },
  templateUrl: './password.html',
  styleUrl: '../internal/form-control-base.css',
})
export class HyPassword extends HyValueControl implements FormValueControl<string> {
  protected readonly messages = ɵinjectLocaleMessages(HY_PASSWORD_MESSAGES);
  readonly value = model('');
  readonly autocomplete = input('new-password');
  readonly minLength = input<number | undefined>(12);
  readonly showStrength = input(true);
  readonly strengthPolicy = input<(value: string) => HyPasswordStrength>();
  readonly strengthMessages = input<Readonly<Partial<Record<HyPasswordStrength, string>>>>();
  readonly strengthTemplate = input<TemplateRef<HyPasswordStrengthContext>>();
  readonly visibilityTemplate = input<TemplateRef<HyPasswordVisibilityContext>>();
  readonly showLabel = input<string>();
  readonly hideLabel = input<string>();
  readonly strengthPrefix = input<string>();
  readonly strengthDisclaimer = input<string>();
  protected readonly revealed = signal(false);
  protected readonly strengthLevel = computed<HyPasswordStrength>(() => {
    const value = this.value();
    const policy = this.strengthPolicy();
    if (policy) return policy(value);
    if (!value) return 'empty';
    if (value.length < (this.minLength() ?? 12)) return 'short';
    const groups = [/[a-z]/u, /[A-Z]/u, /[0-9]/u, /[^a-zA-Z0-9]/u].filter((pattern) =>
      pattern.test(value),
    ).length;
    return groups >= 3 ? 'stronger' : 'variety';
  });
  protected readonly strength = computed(
    () => this.strengthMessages()?.[this.strengthLevel()] ?? this.messages()[this.strengthLevel()],
  );
  protected readonly strengthContext = computed<HyPasswordStrengthContext>(() => ({
    $implicit: this.strength(),
    value: this.value(),
    level: this.strengthLevel(),
  }));
  protected update(event: Event): void {
    if (!this.blocked()) this.value.set((event.target as HTMLInputElement).value);
  }
  protected toggle(): void {
    this.revealed.update((value) => !value);
    this.focus();
  }
  reset(): void {
    this.revealed.set(false);
  }
}

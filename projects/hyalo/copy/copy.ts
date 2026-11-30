import { HyLocale } from '@hyalo/angular/core';
import { HyIcon } from '@hyalo/angular/icon';
import { Clipboard } from '@angular/cdk/clipboard';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';

interface CopyMessages {
  readonly label: string;
  readonly copiedLabel: string;
  readonly failedLabel: string;
}

const COPY_MESSAGES = {
  en: {
    label: 'Copy',
    copiedLabel: 'Copied',
    failedLabel: 'Copy failed. Select and copy the text.',
  },
  fa: {
    label: 'کپی',
    copiedLabel: 'کپی شد',
    failedLabel: 'کپی نشد. متن را انتخاب و کپی کنید.',
  },
} satisfies Record<string, CopyMessages>;

@Component({
  selector: 'hy-copy',
  imports: [HyIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button type="button" (click)="copy()" [attr.aria-label]="effectiveLabel()" [title]="copied() ? effectiveCopiedLabel() : effectiveLabel()">
      <hy-icon [name]="copied() ? 'check' : 'copy'" size="1.15rem" /></button
    ><span class="sr" role="status">{{ status() }}</span
    ><ng-content />`,
  styleUrl: './copy.css',
})
export class HyCopy {
  readonly text = input.required<string>();
  /** The label, copiedLabel and failedLabel default to localized text. */
  readonly label = input<string>();
  readonly copiedLabel = input<string>();
  readonly failedLabel = input<string>();
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  readonly completed = output<boolean>();
  private readonly globalLocale = inject(HyLocale);
  private readonly messages = computed(() => {
    const language = new Intl.Locale(this.locale() ?? this.globalLocale.locale()).language;
    return COPY_MESSAGES[language === 'fa' ? 'fa' : 'en'];
  });
  protected readonly effectiveLabel = computed(() => this.label() ?? this.messages().label);
  protected readonly effectiveCopiedLabel = computed(
    () => this.copiedLabel() ?? this.messages().copiedLabel,
  );
  private readonly effectiveFailedLabel = computed(
    () => this.failedLabel() ?? this.messages().failedLabel,
  );
  private readonly result = signal<boolean | null>(null);
  protected readonly status = computed(() =>
    this.result() === null
      ? ''
      : this.result()
        ? this.effectiveCopiedLabel()
        : this.effectiveFailedLabel(),
  );
  private readonly clipboard = inject(Clipboard);
  private timer?: ReturnType<typeof setTimeout>;
  protected readonly copied = computed(() => this.result() === true);
  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }
  copy(): void {
    clearTimeout(this.timer);
    const success = this.clipboard.copy(this.text());
    this.result.set(success);
    this.completed.emit(success);
    this.timer = setTimeout(() => this.result.set(null), 2000);
  }
}

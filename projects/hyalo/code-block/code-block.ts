import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { HyLocale } from '@hyalo/angular/core';
import { HyCopy } from '@hyalo/angular/copy';
export interface HyCodeSample {
  readonly code: string;
  readonly language: string;
  readonly label: string;
}

/** Built-in text of the code block. Pass any subset to `labels` to replace it. */
export interface HyCodeBlockLabels {
  readonly languages: string;
  readonly copy: (label: string) => string;
}

interface CodeBlockMessages extends HyCodeBlockLabels {
  readonly label: string;
}

const CODE_BLOCK_MESSAGES = {
  en: {
    label: 'Code sample',
    languages: 'Code language',
    copy: (label) => `Copy ${label}`,
  },
  fa: {
    label: 'نمونه کد',
    languages: 'زبان کد',
    copy: (label) => `کپی ${label}`,
  },
} satisfies Record<string, CodeBlockMessages>;

@Component({
  selector: 'hy-code-block',
  imports: [HyCopy],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './code-block.html',
  styleUrl: './code-block.css',
})
export class HyCodeBlock {
  readonly code = input.required<string>();
  readonly language = input('text');
  /** Defaults to the localized "Code sample". */
  readonly label = input<string>();
  readonly copyable = input(true);
  readonly samples = input<readonly HyCodeSample[]>([]);
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  readonly labels = input<Partial<HyCodeBlockLabels>>({});
  private readonly globalLocale = inject(HyLocale);
  private readonly messages = computed(() => {
    const language = new Intl.Locale(this.locale() ?? this.globalLocale.locale()).language;
    return CODE_BLOCK_MESSAGES[language === 'fa' ? 'fa' : 'en'];
  });
  protected readonly text = computed(() => ({ ...this.messages(), ...this.labels() }));
  protected readonly effectiveLabel = computed(() => this.label() ?? this.messages().label);
  protected readonly selected = signal(0);
  protected readonly active = computed(
    () =>
      this.samples()[this.selected()] ?? {
        code: this.code(),
        language: this.language(),
        label: this.effectiveLabel(),
      },
  );
  protected readonly highlighted = signal<string | null>(null);
  private readonly ready = signal(false);
  constructor() {
    const destroy = inject(DestroyRef);
    let generation = 0;
    afterNextRender(() => this.ready.set(true));
    effect(() => {
      const sample = this.active(),
        ready = this.ready(),
        current = ++generation;
      this.highlighted.set(null);
      if (!ready || sample.language === 'text') return;
      void import('./highlight')
        .then((module) => module.highlight(sample.code, sample.language))
        .then((html) => {
          if (!destroy.destroyed && current === generation) this.highlighted.set(html);
        })
        .catch(() => {
          /* Plain source remains usable when the optional highlighter is unavailable. */
        });
    });
  }
}

import {
  TemplateRef,
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  afterNextRender,
  inject,
  input,
  signal,
} from '@angular/core';
import { ɵinjectLocaleMessages, ɵinjectIsBrowser } from '@hyalo/angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { HyMotion } from '@hyalo/angular/motion';

export const HY_SCROLL_TO_TOP_MESSAGES = {
  en: {
    label: 'Back to top',
  },
  fa: {
    label: 'بازگشت به بالای صفحه',
  },
};
@Component({
  selector: 'hy-scroll-to-top',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './scroll-to-top.html',
  styleUrl: './scroll-to-top.css',
})
export class HyScrollToTop {
  protected readonly localeMessages = ɵinjectLocaleMessages(HY_SCROLL_TO_TOP_MESSAGES);
  private readonly document = inject(DOCUMENT);
  private readonly motion = inject(HyMotion);
  private readonly browser = ɵinjectIsBrowser();
  readonly iconTemplate = input<TemplateRef<unknown>>();
  readonly label = input<string>();
  readonly threshold = input(400);
  readonly behavior = input<ScrollBehavior>('smooth');
  /** Focus this heading or landmark after scrolling, so keyboard users return too. */
  readonly targetId = input<string | null>(null);
  protected readonly visible = signal(false);
  private temporaryTarget?: HTMLElement;
  private releaseTemporaryFocus?: () => void;
  constructor() {
    const destroy = inject(DestroyRef);
    destroy.onDestroy(() => this.releaseTemporaryFocus?.());
    afterNextRender(() => {
      const window = this.document.defaultView;
      const update = (): void => this.visible.set((window?.scrollY ?? 0) > this.threshold());
      window?.addEventListener('scroll', update, { passive: true });
      update();
      destroy.onDestroy(() => window?.removeEventListener('scroll', update));
    });
  }
  scroll(): void {
    if (!this.browser) return;
    const target =
      this.document.getElementById(this.targetId() ?? '') ??
      this.document.querySelector<HTMLElement>('h1, main');
    if (target) {
      if (target !== this.temporaryTarget) {
        this.releaseTemporaryFocus?.();
        // Keep authored tabindex values and native focusable controls intact.
        if (!target.hasAttribute('tabindex') && target.tabIndex < 0) {
          target.setAttribute('tabindex', '-1');
          this.temporaryTarget = target;
          const release = (): void => {
            target.removeEventListener('blur', release);
            if (target.getAttribute('tabindex') === '-1') target.removeAttribute('tabindex');
            this.temporaryTarget = undefined;
            this.releaseTemporaryFocus = undefined;
          };
          this.releaseTemporaryFocus = release;
          target.addEventListener('blur', release, { once: true });
        }
      }
      target.focus({ preventScroll: true });
      if (this.document.activeElement !== target) this.releaseTemporaryFocus?.();
    }
    this.document.defaultView?.scrollTo({
      top: 0,
      behavior: this.motion.reduced() ? 'instant' : this.behavior(),
    });
  }
}

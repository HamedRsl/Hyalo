import {
  effect,
  Directive,
  ElementRef,
  afterNextRender,
  booleanAttribute,
  inject,
  input,
  numberAttribute,
  signal,
} from '@angular/core';
import { HyMotion } from '@hyalo/angular/motion';

/** Where a revealed element comes from. */
export type HyRevealFrom = 'up' | 'fade' | 'scale';

/**
 * Fades and lifts an element in when it scrolls into view.
 *
 * ```html
 * @for (item of items; track item.id; let i = $index) {
 *   <article hyReveal [revealDelay]="i * 60">...</article>
 * }
 * ```
 *
 * Content is never hidden by default. The directive only hides an element
 * after hydration, only when it is below the fold, and only when motion is
 * enabled. Elements already on screen are left alone, so server-rendered
 * content does not flash. CSS transitions do the work, so it also runs on the
 * low tier when reduced motion is off.
 *
 * Put it on the glass element itself (`<hy-card hyReveal>`), not on a
 * wrapper around glass. While a wrapper fades, its glass children cannot
 * blur what is behind it, and the blur snaps in when the fade ends.
 */
@Directive({
  selector: '[hyReveal]',
  host: {
    '[style.--hy-reveal-delay.ms]': 'revealDelay()',
    '(focusin)': 'show()',
  },
})
export class HyReveal {
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly motion = inject(HyMotion);

  /** Delay in milliseconds, for staggering. */
  readonly revealDelay = input(0, { transform: numberAttribute });
  /** The starting pose. */
  readonly revealFrom = input<HyRevealFrom>('up');
  /** Reveal again each time the element re-enters the viewport. */
  readonly revealRepeat = input(false, { transform: booleanAttribute });

  private revealed = false;
  private readonly ready = signal(false);

  protected show(): void {
    this.revealed = true;
    if (this.el.hasAttribute('data-hy-reveal')) this.el.setAttribute('data-hy-reveal', 'shown');
  }

  constructor() {
    afterNextRender(() => this.ready.set(true));
    effect((onCleanup) => {
      if (!this.ready()) return;
      if (this.motion.reduced()) {
        // Never leave content invisible after a motion preference changes.
        if (this.el.hasAttribute('data-hy-reveal')) this.show();
        return;
      }
      const repeat = this.revealRepeat();
      if (this.revealed && !repeat) {
        // Repeating can be turned off while the element is hidden again. It stays shown from here.
        this.show();
        return;
      }
      if (typeof IntersectionObserver !== 'function') return;
      let first = true;
      let active = true;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (!active || !entry || this.motion.reduced()) return;
          if (this.el.contains(this.el.ownerDocument.activeElement)) {
            this.show();
            if (!this.revealRepeat()) observer.disconnect();
            first = false;
            return;
          }
          if (this.revealed && !this.revealRepeat()) {
            observer.disconnect();
            return;
          }
          if (first) {
            first = false;
            if (entry.isIntersecting) {
              this.show();
              if (!this.revealRepeat()) observer.disconnect();
              return;
            }
            this.el.setAttribute('data-hy-reveal-from', this.revealFrom());
            this.el.setAttribute('data-hy-reveal', 'hidden');
            return;
          }
          if (entry.isIntersecting) {
            this.revealed = true;
            this.el.setAttribute('data-hy-reveal', 'shown');
            if (!this.revealRepeat()) observer.disconnect();
          } else if (this.revealRepeat()) {
            this.el.setAttribute('data-hy-reveal-from', this.revealFrom());
            this.el.setAttribute('data-hy-reveal', 'hidden');
          }
        },
        { rootMargin: '0px 0px -8% 0px' },
      );
      observer.observe(this.el);
      onCleanup(() => {
        active = false;
        observer.disconnect();
      });
    });
  }
}

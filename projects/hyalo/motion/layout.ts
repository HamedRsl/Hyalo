import {
  numberAttribute,
  DestroyRef,
  Directive,
  ElementRef,
  Injector,
  afterNextRender,
  effect,
  inject,
  input,
} from '@angular/core';
import { HyMotion, MOTION } from './runtime/motion';
import { injectHyVisibility } from './visibility';

/** The caller owns the state change and focus; this directive only animates its own host bounds. */
@Directive({ selector: '[hyFlip]', exportAs: 'hyFlip' })
export class HyFlip {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly motion = inject(HyMotion);
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private animation?: Animation;
  private generation = 0;
  constructor() {
    effect(() => {
      if (!this.motion.enabled()) this.stopAnimation();
    });
    this.destroy.onDestroy(() => {
      this.generation++;
      this.stopAnimation();
    });
  }

  run(change: () => void): void {
    const generation = ++this.generation;
    // On interruption, start from the currently displayed bounds rather than the old target.
    const before =
      this.motion.enabled() && typeof this.host.animate === 'function'
        ? this.host.getBoundingClientRect()
        : null;
    this.stopAnimation();
    change();
    if (!before?.width || !before.height || !this.motion.enabled()) return;
    afterNextRender(
      () => {
        if (this.destroy.destroyed || generation !== this.generation || !this.motion.enabled())
          return;
        const after = this.host.getBoundingClientRect();
        if (!after.width || !after.height) return;
        const animation = this.host.animate(
          [
            {
              transform: `translate(${before.left - after.left}px, ${before.top - after.top}px) scale(${before.width / after.width}, ${before.height / after.height})`,
              transformOrigin: 'top left',
            },
            { transform: 'none', transformOrigin: 'top left' },
          ],
          { duration: MOTION.quick.duration * 1000, easing: MOTION.quick.css, composite: 'add' },
        );
        this.animation = animation;
        const clear = (): void => {
          if (this.animation === animation) this.animation = undefined;
        };
        void animation.finished.then(clear, clear);
      },
      { injector: this.injector },
    );
  }

  private stopAnimation(): void {
    const animation = this.animation;
    this.animation = undefined;
    animation?.cancel();
  }
}

@Directive({ selector: '[hyStagger]' })
export class HyStagger {
  readonly hyStagger = input(50, { transform: (value: unknown) => numberAttribute(value, 50) });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly visible = injectHyVisibility();
  private readonly motion = inject(HyMotion);
  private readonly seen = new WeakSet<Element>();
  private readonly animations = new Set<Animation>();
  constructor() {
    const destroy = inject(DestroyRef);
    const animate = (): void => {
      const enabled = this.motion.enabled();
      const view = this.host.ownerDocument.defaultView;
      const entries: { child: Element; opacity: string }[] = [];
      for (const child of Array.from(this.host.children)) {
        if (this.seen.has(child)) continue;
        this.seen.add(child);
        if (!enabled || typeof child.animate !== 'function') continue;
        entries.push({ child, opacity: view?.getComputedStyle(child).opacity || '1' });
      }

      const step = Math.max(0, Math.min(80, this.hyStagger()));
      for (const [index, { child, opacity }] of entries.entries()) {
        const timing = {
          duration: MOTION.quick.duration * 1000,
          delay: Math.min(300, index * step),
          easing: MOTION.quick.css,
          fill: 'backwards',
        } as const;
        // Opacity must replace the underlying value; only movement should be additive.
        const fade = child.animate([{ opacity: 0 }, { opacity }], timing);
        const move = child.animate([{ transform: 'translateY(8px)' }, { transform: 'none' }], {
          ...timing,
          composite: 'add',
        });
        for (const animation of [fade, move]) {
          this.animations.add(animation);
          const clear = (): void => {
            this.animations.delete(animation);
          };
          void animation.finished.then(clear, clear);
        }
      }
    };
    effect(() => {
      if (!this.motion.enabled() || !this.visible()) {
        this.animations.forEach((a) => a.cancel());
        this.animations.clear();
      }
      if (this.visible()) animate();
    });
    afterNextRender(() => {
      const observer = new MutationObserver(() => {
        if (this.visible()) animate();
      });
      observer.observe(this.host, { childList: true });
      destroy.onDestroy(() => observer.disconnect());
    });
    destroy.onDestroy(() => this.animations.forEach((a) => a.cancel()));
  }
}

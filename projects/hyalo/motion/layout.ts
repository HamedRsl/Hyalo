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

/** CSS normally returns computed origins in pixels; also handle percentages and keywords. */
function originOffset(value: string | undefined, size: number): number {
  if (!value || value === 'center') return size / 2;
  if (value === 'left' || value === 'top') return 0;
  if (value === 'right' || value === 'bottom') return size;
  const number = Number.parseFloat(value);
  return Number.isFinite(number)
    ? value.endsWith('%')
      ? (number * size) / 100
      : number
    : size / 2;
}

/** Compute an additive transform without replacing or animating the authored origin. */
function flipTransform(host: HTMLElement, before: DOMRect, after: DOMRect): string | undefined {
  const style = host.ownerDocument.defaultView?.getComputedStyle(host);
  const sx = before.width / after.width;
  const sy = before.height / after.height;
  const [originX, originY] = style?.transformOrigin.split(/\s+/) ?? [];
  const ox = originOffset(originX, host.offsetWidth || after.width);
  const oy = originOffset(originY, host.offsetHeight || after.height);
  const authored = style?.transform;
  if (!authored || authored === 'none') {
    const dx = before.left - after.left + (sx - 1) * ox;
    const dy = before.top - after.top + (sy - 1) * oy;
    return `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
  }

  // WAAPI adds transforms after the authored transform. Conjugate the desired
  // viewport scale by its invertible 2D linear transform so the visible AABB
  // still starts at the measured bounds. Perspective/singular matrices cannot
  // be reconstructed reliably from two rectangles; leave those changes static.
  const matrix = /^matrix\(([^)]+)\)$/.exec(authored)?.[1]?.split(',').map(Number);
  if (!matrix || matrix.length !== 6 || !matrix.every(Number.isFinite)) return undefined;
  const [a, b, c, d] = matrix as [number, number, number, number, number, number];
  const determinant = a * d - b * c;
  if (Math.abs(determinant) < 1e-10) return undefined;
  const w = host.offsetWidth;
  const h = host.offsetHeight;
  if (!w || !h) return undefined;
  const xs = [-ox, w - ox];
  const ys = [-oy, h - oy];
  const corners = xs.flatMap((x) =>
    ys.map((y): readonly [number, number] => [a * x + c * y, b * x + d * y]),
  );
  const px = -Math.min(...corners.map(([x]) => x));
  const py = -Math.min(...corners.map(([, y]) => y));
  const dx = before.left - after.left + (sx - 1) * px;
  const dy = before.top - after.top + (sy - 1) * py;
  const inverse = (x: number, y: number): readonly [number, number] => [
    (d * x - c * y) / determinant,
    (-b * x + a * y) / determinant,
  ];
  const extraX = inverse(sx * a, sy * b);
  const extraY = inverse(sx * c, sy * d);
  const translation = inverse(dx, dy);
  return `matrix(${[...extraX, ...extraY, ...translation].join(', ')})`;
}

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
        const transform = flipTransform(this.host, before, after);
        if (!transform) return;
        const animation = this.host.animate([{ transform }, { transform: 'none' }], {
          duration: MOTION.quick.duration * 1000,
          easing: MOTION.quick.css,
          composite: 'add',
        });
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

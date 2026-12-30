import { NgTemplateOutlet } from '@angular/common';
import { Dialog, DialogRef } from '@angular/cdk/dialog';
import { createGlobalPositionStrategy, type ScrollStrategy } from '@angular/cdk/overlay';
import type { Direction } from '@angular/cdk/bidi';
import type { Observable } from 'rxjs';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
  type OnChanges,
  ElementRef,
  Injectable,
  Injector,
  TemplateRef,
  afterNextRender,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  viewChild,
  type Type,
  ViewContainerRef,
} from '@angular/core';
import { HyDialogRef, HY_DIALOG_DATA, type HyDrawerConfig } from '@hyalo/angular/dialog';
import {
  HyFidelity,
  ɵinjectLocaleMessages,
  ɵfocusedMobileEditor as focusedMobileEditor,
  ɵtrackMobileViewport as trackMobileViewport,
} from '@hyalo/angular/core';
import { HyDragController, HyMotion, HY_GESTURE_CONFIG, MOTION } from '@hyalo/angular/motion';

/** Space kept between a focused editor and the edges of the sheet body, in pixels. */
const editorGap = 16;

/** Screens too short for a partial stop to show content below the handle, such as a phone on its side. */
const shortScreen = '(max-height: 480px)';

/** Content the lowest stop keeps in view on a short screen, in pixels. */
const shortScreenBody = 96;

export const HY_BOTTOM_SHEET_MESSAGES = {
  en: {
    handle: 'Resize sheet',
    close: 'Close',
    content: 'Sheet content',
  },
  fa: {
    handle: 'تغییر اندازه پنجره',
    close: 'بستن',
    content: 'محتوای پنجره',
  },
};

export interface HyBottomSheetConfig<D = unknown> extends HyDrawerConfig<D> {
  readonly breakpoints?: readonly number[];
  readonly initialBreakpoint?: number;
  readonly handleLabel?: string;
  readonly closeLabel?: string;
  readonly handle?: boolean;
  /** Lets a vertical touch drag on the body resize a partial sheet. The full stop uses native scrolling. */
  readonly scrollHandoff?: boolean;
  readonly handleBehavior?: 'cycle' | 'none';
  readonly canDismiss?:
    boolean | ((result: unknown, reason: HySheetDismissReason) => boolean | Promise<boolean>);
  readonly restoreFocus?: boolean;
  readonly panelClass?: string | readonly string[];
  readonly injector?: Injector;
  readonly viewContainerRef?: ViewContainerRef;
  readonly direction?: Direction;
  readonly hasBackdrop?: boolean;
  readonly backdropClass?: string | string[];
  readonly ariaModal?: boolean;
  readonly closeOnNavigation?: boolean;
  readonly scrollStrategy?: ScrollStrategy;
  readonly minHeight?: string;
  readonly maxHeight?: string;
  readonly width?: string;
  readonly maxWidth?: string;
}
export type HySheetDismissReason = 'programmatic' | 'backdrop' | 'escape' | 'gesture' | 'close';
export interface HySheetDismissal<R = unknown> {
  readonly result: R | undefined;
  readonly reason: HySheetDismissReason;
}
class SheetSurfaceRef<R> extends HyDialogRef<R> {
  constructor(private readonly surface: DialogRef<R>) {
    super(surface);
  }
  dispose(): void {
    this.surface.close();
  }
  request?: (result?: R) => void;
  override close(result?: R): void {
    this.request?.(result);
  }
  finish(result?: R): void {
    super.close(result);
  }
}
interface SheetContext {
  readonly content: Type<unknown> | TemplateRef<unknown>;
  readonly config: HyBottomSheetConfig;
  readonly points: readonly number[];
  readonly snap: ReturnType<typeof signal<number>>;
  readonly height: ReturnType<typeof signal<number>>;
  ref?: HyDialogRef<unknown>;
  move?: (point: number) => void;
  opened?: () => void;
  dismiss?: (result: unknown, reason: HySheetDismissReason) => void;
}
export class HyBottomSheetRef<R = unknown> {
  readonly closed: Promise<R | undefined>;
  readonly opened: Promise<void>;
  readonly dismissed: Promise<HySheetDismissal<R>>;
  readonly breakpoint;
  private readonly error = signal<unknown>(undefined);
  readonly dismissError = this.error.asReadonly();
  private pending?: Promise<boolean>;
  private closing = false;
  private reason: HySheetDismissReason = 'programmatic';
  constructor(
    private readonly ref: SheetSurfaceRef<R>,
    private readonly context: SheetContext,
    private readonly surface: DialogRef<R>,
  ) {
    this.closed = ref.closed;
    this.breakpoint = context.snap.asReadonly();
    this.opened = new Promise<void>((resolve) => {
      context.opened = resolve;
    });
    this.dismissed = this.closed.then((result) => ({ result, reason: this.reason }));
    context.dismiss = (result, reason) => {
      void this.dismiss(result as R, reason).catch((error: unknown) => {
        this.error.set(error);
      });
    };
    ref.request = (result) => context.dismiss?.(result, 'programmatic');
  }
  backdropClick(): Observable<MouseEvent> {
    return this.surface.backdropClick;
  }
  keydownEvents(): Observable<KeyboardEvent> {
    return this.surface.keydownEvents;
  }
  close(result?: R): void {
    void this.dismiss(result).catch((error: unknown) => {
      this.error.set(error);
    });
  }
  dismiss(result?: R, reason: HySheetDismissReason = 'programmatic'): Promise<boolean> {
    if (this.closing) return Promise.resolve(false);
    if (this.pending) return this.pending;
    const guard = this.context.config.canDismiss;
    // Deferring the guard also serializes synchronous reentrant close requests.
    const pending = Promise.resolve()
      .then(() => (typeof guard === 'function' ? guard(result, reason) : guard !== false))
      .then((allowed) => {
        if (!allowed || this.closing) return false;
        this.closing = true;
        this.reason = reason;
        this.ref.finish(result);
        return true;
      })
      .finally(() => {
        if (this.pending === pending) this.pending = undefined;
      });
    this.pending = pending;
    return pending;
  }
  /** @internal Disposal must release the overlay even when a user guard vetoes dismissal. */
  dispose(): void {
    this.closing = true;
    this.ref.exit = null;
    this.ref.dispose();
  }
  snapTo(point: number): void {
    if (!this.context.points.includes(point))
      throw new RangeError('Breakpoint must be in breakpoints.');
    if (point === 0) {
      if (this.context.config.dismissible !== false)
        void this.dismiss(undefined, 'gesture').catch((error: unknown) => {
          this.error.set(error);
        });
      return;
    }
    if (this.closing) return;
    this.context.snap.set(point);
    this.context.move?.(point);
  }
}
@Injectable({ providedIn: 'root' })
export class HyBottomSheet {
  private readonly cdk = inject(Dialog);
  private readonly injector = inject(Injector);
  private readonly fidelity = inject(HyFidelity);
  open<R = unknown, D = unknown>(
    content: Type<unknown> | TemplateRef<unknown>,
    config: HyBottomSheetConfig<D> = {},
  ): HyBottomSheetRef<R> {
    const points = [...new Set([...(config.breakpoints ?? [0.5, 1]), 1])].sort((a, b) => a - b);
    if (!points.length || points.some((p) => !Number.isFinite(p) || p < 0 || p > 1))
      throw new RangeError('breakpoints must contain fractions between zero and one.');
    const initial = config.initialBreakpoint ?? points.find((p) => p > 0) ?? 1;
    if (!points.includes(initial) || initial <= 0)
      throw new RangeError('initialBreakpoint must be a positive configured breakpoint.');
    const context: SheetContext = {
      content,
      config,
      points,
      snap: signal(initial),
      height: signal(0),
    };
    let surface!: SheetSurfaceRef<R>;
    const position = createGlobalPositionStrategy(this.injector)
      .bottom('var(--_hy-keyboard-overlap, 0px)')
      .centerHorizontally();
    const cdkRef = this.cdk.open<R, SheetContext>(HyBottomSheetPanel, {
      data: context,
      injector: config.injector,
      viewContainerRef: config.viewContainerRef,
      direction: config.direction,
      minHeight: config.minHeight,
      maxHeight: config.maxHeight ?? '85dvh',
      scrollStrategy: config.scrollStrategy,
      closeOnNavigation: config.closeOnNavigation,
      role: config.role ?? 'dialog',
      ariaLabel: config.label ?? null,
      ariaModal: config.ariaModal ?? true,
      autoFocus: config.autoFocus ?? 'first-tabbable',
      restoreFocus: config.restoreFocus ?? true,
      disableClose: true,
      hasBackdrop: config.hasBackdrop ?? true,
      backdropClass: config.backdropClass ?? 'hy-backdrop',
      panelClass: [
        'hy-drawer-pane',
        'hy-drawer--bottom',
        'hy-bottom-sheet-pane',
        'hy-mobile-insets',
        ...(typeof config.panelClass === 'string'
          ? [config.panelClass]
          : (config.panelClass ?? [])),
      ],
      positionStrategy: position,
      width: config.width ?? '100%',
      maxWidth: config.maxWidth ?? '100vw',
      height: config.size ?? '85dvh',
      providers: (dialogRef: DialogRef<R>) => {
        surface = new SheetSurfaceRef<R>(dialogRef);
        context.ref = surface as HyDialogRef<unknown>;
        return [
          { provide: HY_DIALOG_DATA, useValue: context },
          { provide: HyDialogRef, useValue: surface },
        ];
      },
    });
    const ref = new HyBottomSheetRef(surface, context, cdkRef);
    const panel = surface.containerElement;
    if (panel) {
      panel.classList.add('hy-glass');
      panel.dataset['material'] =
        this.fidelity.tier() === 'low' ? 'solid' : (config.material ?? 'frosted');
      panel.dataset['thickness'] = 'thick';
    }
    if (config.dismissible !== false) {
      cdkRef.backdropClick.subscribe(() => context.dismiss?.(undefined, 'backdrop'));
      cdkRef.keydownEvents.subscribe((event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) {
          event.preventDefault();
          context.dismiss?.(undefined, 'escape');
        }
      });
    }
    return ref;
  }
}
@Directive({ selector: '[hySheetComponent]' })
class HySheetComponent implements OnChanges {
  private readonly outlet = inject(ViewContainerRef);
  readonly hySheetComponent = input.required<Type<unknown>>();
  readonly hySheetInjector = input.required<Injector>();
  ngOnChanges(): void {
    this.outlet.clear();
    // Sheets accept standalone content types, so NgComponentOutlet's module factory path is unnecessary.
    this.outlet.createComponent(this.hySheetComponent(), { injector: this.hySheetInjector() });
  }
}
@Component({
  selector: 'hy-bottom-sheet-panel',
  imports: [HySheetComponent, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './panel.html',
  styleUrl: './bottom-sheet.css',
})
export class HyBottomSheetPanel {
  protected readonly context = inject(HY_DIALOG_DATA) as SheetContext;
  protected readonly messages = ɵinjectLocaleMessages(HY_BOTTOM_SHEET_MESSAGES);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly motion = inject(HyMotion);
  private readonly gestures = inject(HY_GESTURE_CONFIG);
  private readonly destroy = inject(DestroyRef);
  private readonly injector = inject(Injector);
  protected readonly template =
    this.context.content instanceof TemplateRef ? this.context.content : null;
  protected readonly component = this.template ? null : (this.context.content as Type<unknown>);
  protected readonly contentInjector = Injector.create({
    parent: this.injector,
    providers: [{ provide: HY_DIALOG_DATA, useValue: this.context.config.data }],
  });
  protected readonly templateContext = { $implicit: this.context.config.data };
  protected readonly bodyHeight = signal<number | null>(null);
  private readonly keyboardOpen = signal(false);
  /** Share of the distance from the full stop that partial stops keep. Below one, they sit higher. */
  private readonly stopScale = signal(1);
  protected readonly bodyDrag = (): boolean =>
    this.context.config.scrollHandoff === true &&
    this.context.config.draggable !== false &&
    this.visibleStop(this.context.snap()) < 1;
  private drag?: HyDragController;

  constructor() {
    afterNextRender(() => {
      const panel = this.element.closest<HTMLElement>('.cdk-dialog-container');
      const pane = panel?.closest<HTMLElement>('.hy-bottom-sheet-pane');
      const body = this.element.querySelector<HTMLElement>('.body');
      if (!panel || !pane || !body) return;
      panel.classList.add('hy-sheet-driven');
      panel.style.overflow = 'hidden';
      let entrance: Animation | undefined;
      let exit: Animation | undefined;
      let exitTimer: ReturnType<typeof setTimeout> | undefined;
      let exiting = false;
      const offset = (): number => {
        const parts = getComputedStyle(panel).translate.split(' ');
        const value = Number.parseFloat(parts[1] ?? '0');
        return Number.isFinite(value) ? value : (this.drag?.spring.value ?? 0);
      };
      const interruptEntrance = (): void => {
        if (!entrance) return;
        const value = offset();
        entrance.cancel();
        entrance = undefined;
        this.drag?.spring.set(value);
      };
      const paint = (value: number): void => {
        panel.style.translate = '0 ' + value + 'px';
      };
      const short = panel.ownerDocument.defaultView?.matchMedia?.(shortScreen);
      const updateBody = (): void => {
        const padding = Number.parseFloat(getComputedStyle(panel).paddingBottom) || 0;
        const inset =
          body.getBoundingClientRect().top - panel.getBoundingClientRect().top + padding;
        const height = this.context.height();
        const lowest = this.context.points.find((point) => point > 0) ?? 1;
        // Moving every partial stop by the same share keeps them in order and apart.
        this.stopScale.set(
          short?.matches && height > 0 && lowest < 1
            ? Math.min(1, Math.max(0, 1 - (inset + shortScreenBody) / height) / (1 - lowest))
            : 1,
        );
        this.bodyHeight.set(Math.max(0, height * this.visibleStop(this.context.snap()) - inset));
      };
      const move = (point: number): void => {
        if (exiting) return;
        interruptEntrance();
        updateBody();
        this.drag?.settle(this.context.height() * (1 - this.visibleStop(point)));
      };
      this.context.move = move;
      // A sheet with a fixed size keeps its height when the phone turns, so its observer stays silent.
      const turned = (): void => move(this.context.snap());
      short?.addEventListener('change', turned);
      this.drag = new HyDragController(panel, {
        axis: 'y',
        slop: this.gestures.slop,
        motion: () => !this.motion.reduced(),
        limits: () => [0, this.context.height()],
        enabled: () => this.context.config.draggable !== false,
        canStart: (event) => {
          const target = event.target as Element;
          const fromHandle = !!target.closest('[data-hy-sheet-handle]');
          const interactive = target.closest(
            'button, a[href], input, textarea, select, [contenteditable], [tabindex]:not(.body)',
          );
          const fromBody =
            event.pointerType === 'touch' &&
            body.contains(target) &&
            this.bodyDrag() &&
            !body.contains(interactive);
          if (exiting || (!fromHandle && !fromBody)) return false;
          interruptEntrance();
          return true;
        },
        paint,
        ended: (event) => {
          if (event.cancelled) {
            move(this.context.snap());
            return;
          }
          const fraction = 1 - event.projected / Math.max(1, this.context.height());
          const allowed =
            this.context.config.dismissible === false
              ? this.context.points.filter((p) => p > 0)
              : this.context.points;
          const point = allowed.reduce(
            (a, b) =>
              Math.abs(this.raisedStop(b) - fraction) < Math.abs(this.raisedStop(a) - fraction)
                ? b
                : a,
            // Stops can share one position on a very short screen, where a small drag keeps the current one.
            this.context.snap(),
          );
          if (point === 0) {
            this.context.dismiss?.(undefined, 'gesture');
            move(this.context.snap());
          } else {
            // The sheet already fills the visible height above a keyboard, so a drag picks no stop.
            if (!this.keyboardOpen()) this.context.snap.set(point);
            move(this.context.snap());
          }
        },
      });
      this.context.height.set(panel.offsetHeight);
      updateBody();
      const target = this.context.height() * (1 - this.visibleStop(this.context.snap()));
      this.drag.spring.set(target);
      // The configured stop is the destination; starting there or at zero reverses the entrance.
      if (typeof panel.animate === 'function' && !panel.ownerDocument.hidden) {
        entrance = panel.animate(
          this.motion.reduced()
            ? [{ opacity: 0 }, { opacity: 1 }]
            : [
                { translate: '0 ' + (this.context.height() + 32) + 'px' },
                { translate: '0 ' + target + 'px' },
              ],
          {
            duration:
              (this.motion.reduced() ? MOTION.quick.duration : MOTION.settle.duration) * 1000,
            easing: MOTION.settle.css,
          },
        );
        void entrance.finished.then(
          () => {
            entrance = undefined;
            this.context.opened?.();
          },
          () => this.context.opened?.(),
        );
      } else this.context.opened?.();
      if (this.context.ref)
        this.context.ref.exit = (finish) => {
          exiting = true;
          interruptEntrance();
          const from = this.drag?.spring.value ?? target;
          this.drag?.cancel();
          if (typeof panel.animate !== 'function' || panel.ownerDocument.hidden) {
            finish();
            return;
          }
          exit = panel.animate(
            this.motion.reduced()
              ? [{ opacity: 1 }, { opacity: 0 }]
              : [
                  { translate: '0 ' + from + 'px' },
                  { translate: '0 ' + (this.context.height() + 32) + 'px' },
                ],
            { duration: MOTION.quick.duration * 1000, easing: MOTION.quick.css, fill: 'forwards' },
          );
          let completed = false;
          const complete = (): void => {
            if (completed) return;
            completed = true;
            clearTimeout(exitTimer);
            finish();
          };
          // A throttled animation clock must not hold focus and scroll lock after the exit duration.
          exitTimer = setTimeout(complete, MOTION.quick.duration * 1000 + 32);
          void exit.finished.then(complete, complete);
        };
      const measure = (): void => {
        const height = panel.offsetHeight;
        if (height === this.context.height() || exiting) return;
        this.context.height.set(height);
        move(this.context.snap());
      };
      const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
      observer?.observe(panel);
      const minHeight = pane.style.minHeight;
      const maxHeight = pane.style.maxHeight;
      const view = pane.ownerDocument.defaultView;
      const keyboardHeight = 'var(--_hy-keyboard-viewport)';
      const cap = (property: string, value: string, fallback: string): string =>
        value && view?.CSS?.supports(property, `min(${value}, 1px)`)
          ? `min(${value}, ${keyboardHeight})`
          : fallback;
      let previousHeight = '';
      const stopViewport = trackMobileViewport(pane, () => {
        const visibleHeight = pane.style.getPropertyValue('--_hy-keyboard-viewport');
        const keyboardVisible = !!visibleHeight;
        const resized = visibleHeight !== previousHeight;
        previousHeight = visibleHeight;
        // A focused editor needs native body panning even at a partial snap. Avoid
        // turning a form scroll into a sheet resize when the visible viewport shrinks.
        const toggled = keyboardVisible !== this.keyboardOpen();
        this.keyboardOpen.set(keyboardVisible);
        if (toggled && !exiting) {
          if (keyboardVisible) this.drag?.cancel();
          // Cancelling also stops a snap that is still settling, so send it on to its stop.
          move(this.context.snap());
        }
        // Moving between editors keeps the size. Rewriting it repaints the glass on every move.
        if (resized) {
          pane.style.minHeight = minHeight;
          pane.style.maxHeight = maxHeight;
        }
        if (resized && keyboardVisible) {
          // Resolve custom properties before testing min(). CSS.supports accepts var()
          // syntactically even when the variable resolves to a keyword such as none.
          const sizing = view?.getComputedStyle(pane);
          const minimum = sizing?.minHeight ?? minHeight;
          const maximum = sizing?.maxHeight ?? maxHeight;
          pane.style.minHeight = cap('min-height', minimum, '0px');
          pane.style.maxHeight = cap('max-height', maximum, keyboardHeight);
        }
        if (resized) measure();
        if ((!keyboardVisible && !toggled) || exiting) return;
        afterNextRender(
          () => {
            // Closing the keyboard shrinks the sheet back to its stop, so keep whatever has focus in view.
            const active = focusedMobileEditor(body) ?? body.querySelector(':focus');
            if (!active) return;
            const bounds = body.getBoundingClientRect();
            const field = active.getBoundingClientRect();
            // Leave room for the focus ring and the hint under the field, as far as a short body allows.
            const gap = Math.max(0, Math.min(editorGap, (bounds.height - field.height) / 2));
            const bottom = bounds.bottom - gap;
            const top = bounds.top + gap;
            if (field.bottom > bottom) body.scrollTop += field.bottom - bottom;
            else if (field.top < top) body.scrollTop += field.top - top;
          },
          { injector: this.injector },
        );
      });
      this.destroy.onDestroy(() => {
        stopViewport();
        short?.removeEventListener('change', turned);
        observer?.disconnect();
        clearTimeout(exitTimer);
        entrance?.cancel();
        exit?.cancel();
        this.drag?.destroy();
        this.context.move = undefined;
      });
    });
  }
  /** The share of the sheet that a stop shows, which can be more than the stop itself. */
  private visibleStop(point: number): number {
    // A partial stop of the little height a keyboard leaves can hide the editor altogether,
    // so the sheet uses all of it and returns to the selected stop when the keyboard closes.
    return this.keyboardOpen() ? 1 : this.raisedStop(point);
  }
  /** A partial stop with its extra height on a short screen. Zero stays the dismissal stop. */
  private raisedStop(point: number): number {
    return point > 0 ? 1 - (1 - point) * this.stopScale() : 0;
  }
  protected cycle(direction = 1): void {
    if (this.context.config.handleBehavior === 'none') return;
    const points = this.context.points.filter((p) => p > 0);
    const index = points.indexOf(this.context.snap());
    const point = points[(index + direction + points.length) % points.length] ?? 1;
    this.context.snap.set(point);
    this.context.move?.(point);
  }
  protected keys(event: KeyboardEvent): void {
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.cycle(1);
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.cycle(-1);
    }
  }
  protected close(): void {
    this.context.dismiss?.(undefined, 'close');
  }
}
@Component({
  selector: 'hy-bottom-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './bottom-sheet.html',
})
export class HyBottomSheetHost {
  private readonly service = inject(HyBottomSheet);
  private readonly destroy = inject(DestroyRef);
  protected readonly projected = viewChild.required<TemplateRef<unknown>>('content');
  readonly content = input<TemplateRef<unknown>>();
  readonly open = model(false);
  readonly label = input.required<string>();
  readonly options = input<HyBottomSheetConfig>({});
  readonly closed = output<unknown>();
  readonly opened = output<void>();
  readonly dismissed = output<HySheetDismissal>();
  readonly dismissError = output<unknown>();
  readonly breakpointChange = output<number>();
  private readonly ref = signal<HyBottomSheetRef | undefined>(undefined);
  private destroyed = false;
  constructor() {
    effect(() => {
      if (this.open() && !this.ref()) {
        const ref = this.service.open(this.content() ?? this.projected(), {
          ...this.options(),
          label: this.label(),
        });
        this.ref.set(ref);
        void ref.opened.then(() => {
          if (!this.destroyed && this.ref() === ref) this.opened.emit();
        });
        void ref.dismissed.then((event) => {
          if (!this.destroyed) this.dismissed.emit(event);
        });
        void ref.closed.then((result) => {
          if (!this.destroyed && this.ref() === ref) {
            this.ref.set(undefined);
            this.open.set(false);
            this.closed.emit(result);
          }
        });
      } else if (!this.open()) {
        const ref = this.ref();
        if (ref)
          void ref
            .dismiss()
            .then((allowed) => {
              if (!allowed && this.ref() === ref && !this.destroyed) this.open.set(true);
            })
            .catch((error: unknown) => {
              if (!this.destroyed && this.ref() === ref) {
                this.open.set(true);
                this.dismissError.emit(error);
              }
            });
      }
    });
    effect(() => {
      const error = this.ref()?.dismissError();
      if (error !== undefined) this.dismissError.emit(error);
    });
    effect(() => {
      const point = this.ref()?.breakpoint();
      if (point !== undefined) this.breakpointChange.emit(point);
    });
    this.destroy.onDestroy(() => {
      this.destroyed = true;
      this.ref()?.dispose();
    });
  }
  snapTo(point: number): void {
    this.ref()?.snapTo(point);
  }
}

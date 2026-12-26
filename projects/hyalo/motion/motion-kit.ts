import {
  Directive,
  ElementRef,
  InjectionToken,
  afterRenderEffect,
  inject,
  input,
  output,
  type Provider,
  isDevMode,
} from '@angular/core';

export type HyMotionTrigger = 'manual' | 'enter' | 'hover' | 'press' | 'focus' | 'in-view';

export interface HyMotionKitOptions {
  readonly duration?: number;
  readonly reducedMotion?: 'system' | 'always' | 'never';
}

export interface HyMotionKitHandle {
  readonly ready: Promise<unknown>;
  cancel(): void;
}

export interface HyMotionKitRuntime<Name extends string = string> {
  animate(host: Element, name: Name, options?: HyMotionKitOptions): HyMotionKitHandle;
}

export interface HyMotionKitConfig<Name extends string = string> extends HyMotionKitOptions {
  /**
   * Pass a static dynamic import, e.g. () => import('@hyalo/motion').
   * The independent kit is opt-in; regular Hyalo consumers never resolve it.
   */
  readonly load: () => Promise<HyMotionKitRuntime<Name>>;
}

interface MotionKitProvider {
  readonly options: HyMotionKitOptions;
  load(): Promise<HyMotionKitRuntime>;
}

const HY_MOTION_KIT = new InjectionToken<MotionKitProvider>('HY_MOTION_KIT');

/** Registers a lazy framework-independent motion kit, without changing existing HyMotion. */
export function provideHyaloMotion<Name extends string>(config: HyMotionKitConfig<Name>): Provider {
  return {
    provide: HY_MOTION_KIT,
    useFactory: (): MotionKitProvider => {
      let pending: Promise<HyMotionKitRuntime> | undefined;
      const { load, ...options } = config;
      return {
        options,
        load: () => {
          pending ??= Promise.resolve()
            .then(load)
            .then((runtime) => runtime as unknown as HyMotionKitRuntime)
            .catch((error: unknown) => {
              pending = undefined;
              throw error;
            });
          return pending;
        },
      };
    },
  };
}

/** Named lazy motion on the host. No DOM work during SSR; no markup wrapper. */
@Directive({ selector: '[hyMotion]', exportAs: 'hyMotion' })
export class HyMotionDirective {
  readonly name = input.required<string>({ alias: 'hyMotion' });
  readonly motionTrigger = input<HyMotionTrigger>('enter');
  readonly motionDuration = input<number>();
  readonly motionError = output<unknown>();
  private readonly host = inject<ElementRef<Element>>(ElementRef).nativeElement;
  private readonly kit = inject(HY_MOTION_KIT, { optional: true });
  private pending = 0;
  private running: HyMotionKitHandle | undefined;
  private playCurrent: (() => void) | undefined;
  /** play() was called before the first render. */
  private playRequested = false;

  constructor() {
    if (!this.kit && isDevMode())
      console.warn('[hyalo] hyMotion does nothing without provideHyaloMotion().'); // eslint-disable-line no-console
    afterRenderEffect((onCleanup) => {
      const name = this.name();
      const trigger = this.motionTrigger();
      const duration = this.motionDuration();
      const cleanups: (() => void)[] = [];
      let alive = true;
      const play = (): void => {
        if (!alive || !this.kit || !name) return;
        this.running?.cancel();
        const generation = ++this.pending;
        const options = { ...this.kit.options, ...(duration === undefined ? {} : { duration }) };
        if (this.host.ownerDocument.documentElement.getAttribute('data-hy-motion') === 'reduced') {
          return;
        }
        void this.kit
          .load()
          .then((runtime) => {
            if (generation !== this.pending) return;
            const handle = runtime.animate(this.host, name, options);
            this.running = handle;
            return handle.ready;
          })
          .catch((error: unknown) => {
            if (generation === this.pending) this.motionError.emit(error);
          });
      };
      this.playCurrent = play;
      const on = (event: string, handler: EventListener): void => {
        this.host.addEventListener(event, handler);
        cleanups.push(() => this.host.removeEventListener(event, handler));
      };
      if (this.kit) {
        if (trigger === 'enter' || this.playRequested) play();
        this.playRequested = false;
        if (trigger === 'press') on('click', play);
        if (trigger === 'focus') on('focusin', play);
        if (trigger === 'hover') {
          on('pointerenter', (event) => {
            if ((event as PointerEvent).pointerType !== 'touch') play();
          });
          on('pointerleave', () => this.cancel());
        }
        if (trigger === 'in-view') {
          const Observer = this.host.ownerDocument.defaultView?.IntersectionObserver;
          if (Observer) {
            const observer = new Observer((entries) => {
              if (entries.some((entry) => entry.isIntersecting)) {
                observer.disconnect();
                play();
              }
            });
            observer.observe(this.host);
            cleanups.push(() => observer.disconnect());
          } else play();
        }
      }
      onCleanup(() => {
        alive = false;
        this.playCurrent = undefined;
        this.cancel();
        for (const cleanup of cleanups) cleanup();
      });
    });
  }

  /** Plays now, or right after the first render when called earlier. */
  play(): void {
    if (this.playCurrent) this.playCurrent();
    else this.playRequested = true;
  }

  cancel(): void {
    this.playRequested = false;
    ++this.pending;
    this.running?.cancel();
    this.running = undefined;
  }
}

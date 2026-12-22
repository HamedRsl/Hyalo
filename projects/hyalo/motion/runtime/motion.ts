import {
  DOCUMENT,
  DestroyRef,
  Injectable,
  computed,
  inject,
  signal,
  type WritableSignal,
} from '@angular/core';
import { HY_CONFIG } from '@hyalo/angular/core';
import { ɵinjectIsBrowser as injectIsBrowser } from '@hyalo/angular/core';
import { HyFidelity } from '@hyalo/angular/core';
import type { HyGsap } from '@hyalo/angular/core';

interface DocumentMotion {
  preference: boolean | null;
  marker: string | null;
  readonly reduced: WritableSignal<boolean>;
}

// Independent injectors share the effective state written to the same document.
const documentMotion = new WeakMap<Document, DocumentMotion>();

function motionForDocument(document: Document): DocumentMotion {
  const marker = document.documentElement.getAttribute('data-hy-motion');
  const stored = documentMotion.get(document);
  const state = stored ?? { preference: null, marker: null, reduced: signal(false) };
  if (!stored || state.marker !== marker)
    state.preference = marker === 'reduced' ? true : marker === 'full' ? false : null;
  documentMotion.set(document, state);
  return state;
}

/** One named motion: duration in seconds plus matching GSAP and CSS easings. */
export interface HyMotionPreset {
  readonly duration: number;
  readonly ease: string;
  readonly css: string;
}

/**
 * The shared motion vocabulary. CSS has the same values as `--hy-dur-*` and
 * `--hy-ease-*` tokens.
 *
 * - `settle`: the default for anything that moves into place.
 * - `pop`: a small overshoot. Only for motion the user caused, such as a
 *   toggle they just pressed. Never for things that appear on their own.
 * - `quick`: acknowledgements, like a press or a hover.
 * - `scene`: large, slow movements such as section reveals.
 */
export const MOTION = {
  settle: { duration: 0.44, ease: 'power3.out', css: 'cubic-bezier(0.215, 0.61, 0.355, 1)' },
  pop: { duration: 0.5, ease: 'back.out(1.5)', css: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
  quick: { duration: 0.22, ease: 'power2.out', css: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)' },
  scene: { duration: 0.9, ease: 'expo.out', css: 'cubic-bezier(0.16, 1, 0.3, 1)' },
} as const satisfies Record<string, HyMotionPreset>;

/**
 * Motion state for the whole app: whether the user prefers reduced motion,
 * whether effects may run at all, and lazy access to GSAP.
 */
@Injectable({ providedIn: 'root' })
export class HyMotion {
  private readonly config = inject(HY_CONFIG);
  private readonly fidelity = inject(HyFidelity);
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = injectIsBrowser();
  private readonly documentState = motionForDocument(this.document);
  private query?: MediaQueryList;
  private gsapPromise: Promise<HyGsap | null> | undefined;

  /** True when the OS asks for reduced motion, or the app forced it. */
  readonly reduced = this.documentState.reduced.asReadonly();

  /** True when decorative motion (tilt, magnetic, reveal) may run. */
  readonly enabled = computed(() => !this.reduced() && this.fidelity.tier() !== 'low');

  constructor() {
    if (this.isBrowser && typeof matchMedia === 'function') {
      const query = matchMedia('(prefers-reduced-motion: reduce)');
      this.query = query;
      const update = (): void => this.syncReduced();
      query.addEventListener('change', update);
      inject(DestroyRef).onDestroy(() => query.removeEventListener('change', update));
    }
    this.syncReduced();
  }

  /**
   * Requests reduced or normal motion without overriding the OS preference.
   * CSS follows the effective choice via `data-hy-motion`. Pass `null` to
   * follow only the OS setting.
   */
  setReduced(reduced: boolean | null): void {
    this.documentState.preference = reduced;
    this.syncReduced();
  }

  private syncReduced(): void {
    const root = this.document.documentElement;
    const { preference } = this.documentState;
    const reduced = preference === true || this.query?.matches === true;
    const marker = reduced ? 'reduced' : preference === false ? 'full' : null;
    this.documentState.marker = marker;
    if (marker === null) root.removeAttribute('data-hy-motion');
    else root.setAttribute('data-hy-motion', marker);
    this.documentState.reduced.set(reduced);
  }

  /**
   * Shares the configured GSAP load. Resolves to `null` on the server, without
   * a loader, or if the load fails. A later call can retry a failed load.
   */
  gsap(): Promise<HyGsap | null> {
    const loader = this.config.gsap;
    if (!this.isBrowser || !loader) return Promise.resolve(null);
    this.gsapPromise ??= Promise.resolve()
      .then(loader)
      .catch(() => {
        this.gsapPromise = undefined;
        return null;
      });
    return this.gsapPromise;
  }
}

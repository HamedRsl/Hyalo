import { InjectionToken, Provider, inject } from '@angular/core';
import type { HyFidelityTier, HyMaterial, HySize, HyTone } from './axes';
import type { HyGsapLoader } from './gsap';
import type { HyLocaleMessagesEntry } from '../../locale-text';

/** Behavioral defaults for supported component families. Explicit inputs win. */
export interface HyComponentPolicies {
  readonly select?: {
    readonly wrap?: boolean;
    readonly typeaheadDelay?: number;
    readonly canSelectNullable?: boolean;
  };
  readonly tooltip?: {
    readonly showDelay?: number;
    readonly hideDelay?: number;
    readonly touch?: 'ignore' | 'show';
  };
}

/** Global defaults read by every Hyalo component. */
export interface HyConfig {
  readonly components?: HyComponentPolicies;
  readonly locale?: string;
  /**
   * Text for more languages, or changes to the built-in English and Persian text.
   * Create each entry with `localeMessages()`. Entries from parent providers are kept,
   * and a later entry wins for the same key.
   */
  readonly messages?: readonly HyLocaleMessagesEntry[];
  /** Default material for glass surfaces. */
  readonly material: HyMaterial;
  /** Default control size. */
  readonly size: HySize;
  /** Default tone for buttons and other coloured controls. */
  readonly tone: HyTone;
  /**
   * Forces a fidelity tier instead of detecting it. Handy for tests,
   * screenshots and low-end kiosks.
   */
  readonly fidelity?: HyFidelityTier;
  /**
   * Loads GSAP on demand. Without it, Hyalo falls back to CSS transitions,
   * so GSAP stays an optional dependency.
   *
   * ```ts
   * provideHyalo({ gsap: () => import('gsap').then((m) => m.gsap) })
   * ```
   */
  readonly gsap?: HyGsapLoader;
  /**
   * Maps a palette name to its stylesheet URL for HyPalette. Defaults to
   * `palette-<name>.css`, which is what a non-injected `bundleName` entry
   * in angular.json produces.
   */
  readonly paletteHref?: (name: string) => string;
}

const DEFAULTS: HyConfig = {
  material: 'frosted',
  size: 'md',
  tone: 'primary',
};

/** Resolved Hyalo configuration. Use {@link provideHyalo} to change it. */
export const HY_CONFIG = new InjectionToken<HyConfig>('HY_CONFIG', {
  providedIn: 'root',
  factory: () => DEFAULTS,
});

/**
 * Sets Hyalo defaults. Works in `app.config.ts` and in a component's
 * `providers`, where it merges with whatever the parent injector provides.
 * That makes it easy to switch one section of a page to `solid`, for example.
 */
export function provideHyalo(config: Partial<HyConfig> = {}): Provider {
  return {
    provide: HY_CONFIG,
    useFactory: (): HyConfig => {
      const parent = inject(HY_CONFIG, { skipSelf: true, optional: true }) ?? DEFAULTS;
      return {
        ...parent,
        ...config,
        messages: [...(parent.messages ?? []), ...(config.messages ?? [])],
        components: {
          select: { ...parent.components?.select, ...config.components?.select },
          tooltip: { ...parent.components?.tooltip, ...config.components?.tooltip },
        },
      };
    },
  };
}

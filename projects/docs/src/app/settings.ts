import { Directionality } from '@angular/cdk/bidi';
import { DestroyRef, DOCUMENT, Injectable, computed, effect, inject, signal } from '@angular/core';
import {
  HyAppearance,
  HyLocale,
  HyFidelity,
  type HyMaterial,
  type HyFidelityTier,
} from '@hyalo/angular/core';
import { HyMotion } from '@hyalo/angular/motion';
import { HyPalette, type HyPaletteName } from '@hyalo/angular/theme';

export type ThemeChoice = 'system' | 'light' | 'dark';
export type DirChoice = 'ltr' | 'rtl';
export type MotionChoice = 'system' | 'full' | 'reduced';

/** Keys shared with the pre-paint script in index.html and hyalo-site. Keep them in sync. */
const PALETTE_KEY = 'hy-palette';
export const THEME_KEY = 'hy-theme';
export const THEME_TOKENS_KEY = 'hy-theme-tokens';

function readTheme(): ThemeChoice {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'system' || saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Storage can be blocked or unavailable during SSR.
  }
  return 'system';
}

function saveTheme(theme: ThemeChoice): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage can be blocked. The theme still applies for this visit.
  }
}

/**
 * Display settings for trying the kit: theme, palette, direction, motion
 * and fidelity. Writes them to <html> so every component, overlays
 * included, picks them up. Theme and palette are remembered across visits.
 */
@Injectable({ providedIn: 'root' })
export class DocsSettings {
  private readonly document = inject(DOCUMENT);
  private readonly motion = inject(HyMotion);
  private readonly fidelity = inject(HyFidelity);
  private readonly appearance = inject(HyAppearance);
  private readonly localeService = inject(HyLocale);
  private readonly dir = inject(Directionality);
  private readonly palettes = inject(HyPalette);

  readonly locale = this.localeService.locale;
  readonly material = this.appearance.material;
  readonly detectedTier = this.fidelity.detected;
  readonly tierChoice = computed(() => this.fidelity.override() ?? 'auto');
  readonly theme = signal<ThemeChoice>(readTheme());
  readonly direction = signal<DirChoice>('ltr');
  readonly motionChoice = signal<MotionChoice>('system');

  constructor() {
    effect(() => {
      const root = this.document.documentElement;
      const theme = this.theme();
      if (theme === 'system') root.removeAttribute('data-hy-theme');
      else root.setAttribute('data-hy-theme', theme);
      saveTheme(theme);
    });
    const view = this.document.defaultView;
    const onStorage = (event: StorageEvent): void => {
      if (event.key === THEME_KEY) this.theme.set(readTheme());
    };
    view?.addEventListener('storage', onStorage);
    inject(DestroyRef).onDestroy(() => view?.removeEventListener('storage', onStorage));
    effect(() => {
      const dir = this.direction();
      const root = this.document.documentElement;
      root.setAttribute('dir', dir);
      root.setAttribute('lang', this.locale());
      this.dir.valueSignal.set(dir);
    });
    effect(() => {
      const choice = this.motionChoice();
      this.motion.setReduced(choice === 'system' ? null : choice === 'reduced');
    });
  }

  readonly tier = this.fidelity.tier;

  /** The palette the picker shows as chosen, before its stylesheet arrives. */
  readonly palette = this.palettes.selected;
  readonly paletteLoading = computed(() => this.palettes.selected() !== this.palettes.current());

  setTier(tier: string): void {
    if (tier === 'auto') this.fidelity.setTier(null);
    else if (['high', 'medium', 'low'].includes(tier))
      this.fidelity.setTier(tier as HyFidelityTier);
  }

  setLocale(value: string): void {
    if (value === 'en' || value === 'fa') this.localeService.setLocale(value);
  }
  setMaterial(value: string): void {
    this.appearance.material.set(
      ['clear', 'frosted', 'tinted', 'solid'].includes(value) ? (value as HyMaterial) : null,
    );
  }

  setPalette(name: HyPaletteName | null): void {
    this.palettes
      .use(name)
      .then(() => {
        this.clearLandingTokenOverrides();
        try {
          if (name) localStorage.setItem(PALETTE_KEY, name);
          else localStorage.removeItem(PALETTE_KEY);
        } catch {
          // Storage can be blocked. The palette still applies for this visit.
        }
      })
      .catch(() => undefined); // HyPalette has already put the previous choice back.
  }

  preloadPalette(name: HyPaletteName | null): void {
    if (name) this.palettes.preload(name);
  }

  private clearLandingTokenOverrides(): void {
    const style = this.document.documentElement.style;
    const toRemove = new Set<string>();
    for (let i = 0; i < style.length; i++) {
      const prop = style.item(i);
      if (prop.startsWith('--hy-')) toRemove.add(prop);
    }
    try {
      const raw = localStorage.getItem(THEME_TOKENS_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          for (const key of Object.keys(parsed)) {
            if (key.startsWith('--hy-')) toRemove.add(key);
          }
        }
      }
      localStorage.removeItem(THEME_TOKENS_KEY);
    } catch {
      // Storage can be blocked or malformed.
    }
    for (const prop of toRemove) style.removeProperty(prop);
  }
}

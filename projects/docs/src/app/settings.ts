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
export const PALETTE_KEY = 'hy-palette';
export const THEME_KEY = 'hy-theme';
export const THEME_TOKENS_KEY = 'hy-theme-tokens';
/**
 * Legacy landing token key written by older hyalo-site builds.
 * Cleared alongside `hy-theme-tokens` when selecting a docs palette so
 * returning to the landing page cannot resurrect stale token overrides.
 */
export const LEGACY_LANDING_TOKENS_KEY = 'hyalo-theme-tokens-1';

const PALETTE_RE = /^(aurora|ember|orchid|ocean|rose|graphite)$/;
const TOKEN_KEY_RE = /^--hy-[a-z0-9-]+$/;
const TOKEN_VAL_RE = /^[#a-zA-Z0-9(),.%\s/_-]+$/;
const BAD_TOKEN_VAL_RE = /url\s*\(|expression\s*\(|@import/i;
const COLOR_SCHEME_QUERY = '(prefers-color-scheme: dark)';

/**
 * Tokens whose flat single-scheme values depend on light/dark polarity
 * (surfaces, inks, lines, semantic/accent/glass colors). Scheme-independent
 * tokens such as radius, blur, density, and button shape are intentionally
 * excluded so they survive theme switches.
 */
const SCHEME_DEPENDENT_TOKENS: ReadonlySet<string> = new Set([
  '--hy-bg',
  '--hy-surface-1',
  '--hy-surface-2',
  '--hy-surface-3',
  '--hy-surface-4',
  '--hy-ink',
  '--hy-ink-2',
  '--hy-ink-3',
  '--hy-ink-2-glass',
  '--hy-ink-3-glass',
  '--hy-line',
  '--hy-line-strong',
  '--hy-primary',
  '--hy-primary-hover',
  '--hy-primary-ink',
  '--hy-primary-wash',
  '--hy-secondary',
  '--hy-secondary-ink',
  '--hy-focus-ring',
  '--hy-success',
  '--hy-success-wash',
  '--hy-warning',
  '--hy-warning-wash',
  '--hy-danger',
  '--hy-danger-ink',
  '--hy-danger-wash',
  '--hy-scrim',
  '--hy-field-bg',
  '--hy-glass-tint',
  '--hy-glass-fill-top',
  '--hy-glass-fill-bottom',
  '--hy-glass-edge',
  '--hy-glass-border',
  '--hy-glass-shadow',
  '--hy-glass-shadow-thin',
  '--hy-glass-shadow-thick',
  '--hy-glass-reflection',
  '--hy-glass-glow',
]);

export function isSchemeDependentToken(key: string, value?: string): boolean {
  if (!SCHEME_DEPENDENT_TOKENS.has(key)) return false;
  if (value && /^light-dark\s*\(/i.test(value.trim())) return false;
  return true;
}

function readTheme(): ThemeChoice {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'system' || saved === 'light' || saved === 'dark') return saved;
  } catch {
    // Storage can be blocked or unavailable during SSR.
  }
  return 'system';
}

function readPalette(): HyPaletteName | null {
  try {
    const saved = localStorage.getItem(PALETTE_KEY);
    return saved && PALETTE_RE.test(saved) ? (saved as HyPaletteName) : null;
  } catch {
    return null;
  }
}

export function parseThemeTokens(raw: string | null): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const valid: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (
        TOKEN_KEY_RE.test(key) &&
        typeof value === 'string' &&
        value.length > 0 &&
        value.length <= 120 &&
        TOKEN_VAL_RE.test(value) &&
        !BAD_TOKEN_VAL_RE.test(value)
      ) {
        valid[key] = value;
      }
    }
    return valid;
  } catch {
    return {};
  }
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
  private readonly appliedTokenKeys = new Set<string>();

  readonly locale = this.localeService.locale;
  readonly material = this.appearance.material;
  readonly detectedTier = this.fidelity.detected;
  readonly tierChoice = computed(() => this.fidelity.override() ?? 'auto');
  readonly theme = signal<ThemeChoice>(readTheme());
  readonly direction = signal<DirChoice>('ltr');
  readonly motionChoice = signal<MotionChoice>('system');
  private lastTheme: ThemeChoice = this.theme();
  private themeChangeFromStorage = false;

  constructor() {
    effect(() => {
      const root = this.document.documentElement;
      const theme = this.theme();
      const previous = this.lastTheme;
      const fromStorage = this.themeChangeFromStorage;
      this.lastTheme = theme;
      this.themeChangeFromStorage = false;

      if (theme === 'system') root.removeAttribute('data-hy-theme');
      else root.setAttribute('data-hy-theme', theme);

      if (previous !== theme) {
        this.reconcileSchemeDependentTokens(!fromStorage);
      }
      if (!fromStorage) {
        saveTheme(theme);
      }
    });
    const view = this.document.defaultView;
    const onStorage = (event: StorageEvent): void => {
      if (event.key === null) {
        const nextTheme = readTheme();
        if (nextTheme !== this.theme()) {
          this.themeChangeFromStorage = true;
          this.theme.set(nextTheme);
        }
        this.syncLandingTokenOverrides();
        void this.palettes.use(readPalette()).catch(() => undefined);
      } else if (event.key === THEME_KEY) {
        const nextTheme = readTheme();
        if (nextTheme !== this.theme()) {
          this.themeChangeFromStorage = true;
          this.theme.set(nextTheme);
        }
      } else if (event.key === THEME_TOKENS_KEY) {
        this.syncLandingTokenOverrides();
      } else if (event.key === PALETTE_KEY) {
        void this.palettes.use(readPalette()).catch(() => undefined);
      }
    };
    view?.addEventListener('storage', onStorage);

    let detachMedia: (() => void) | null = null;
    try {
      const mq =
        typeof view?.matchMedia === 'function' ? view.matchMedia(COLOR_SCHEME_QUERY) : null;
      if (mq) {
        const onMediaChange = (): void => {
          if (this.theme() === 'system') {
            this.reconcileSchemeDependentTokens(true);
          }
        };
        if (typeof mq.addEventListener === 'function') {
          mq.addEventListener('change', onMediaChange);
          detachMedia = () => mq.removeEventListener('change', onMediaChange);
        } else if (typeof mq.addListener === 'function') {
          mq.addListener(onMediaChange);
          detachMedia = () => mq.removeListener(onMediaChange);
        }
      }
    } catch {
      // Ignore restricted matchMedia implementations.
    }

    inject(DestroyRef).onDestroy(() => {
      view?.removeEventListener('storage', onStorage);
      detachMedia?.();
      detachMedia = null;
    });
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

  private clearInlineHyTokens(): void {
    const style = this.document.documentElement.style;
    const toRemove = new Set<string>(this.appliedTokenKeys);
    this.appliedTokenKeys.clear();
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
    } catch {
      // Storage can be blocked or malformed.
    }
    for (const prop of toRemove) style.removeProperty(prop);
  }

  private reconcileSchemeDependentTokens(persist: boolean): void {
    const style = this.document.documentElement.style;
    const toRemove = new Set<string>();

    for (const key of SCHEME_DEPENDENT_TOKENS) {
      const inlineValue = style.getPropertyValue(key);
      if (inlineValue && isSchemeDependentToken(key, inlineValue)) {
        toRemove.add(key);
      }
    }
    for (const key of this.appliedTokenKeys) {
      const inlineValue = style.getPropertyValue(key);
      if (isSchemeDependentToken(key, inlineValue)) {
        toRemove.add(key);
      }
    }

    let raw: string | null;
    try {
      raw = localStorage.getItem(THEME_TOKENS_KEY);
    } catch {
      raw = null;
    }

    if (raw) {
      const tokens = parseThemeTokens(raw);
      const retained: Record<string, string> = {};
      let removedFromStorage = false;
      for (const [key, value] of Object.entries(tokens)) {
        if (isSchemeDependentToken(key, value)) {
          toRemove.add(key);
          removedFromStorage = true;
        } else {
          retained[key] = value;
        }
      }
      if (persist && removedFromStorage) {
        try {
          if (Object.keys(retained).length > 0) {
            localStorage.setItem(THEME_TOKENS_KEY, JSON.stringify(retained));
          } else {
            localStorage.removeItem(THEME_TOKENS_KEY);
          }
        } catch {
          // Storage can be blocked.
        }
      }
    }

    for (const prop of toRemove) {
      style.removeProperty(prop);
      this.appliedTokenKeys.delete(prop);
    }
  }

  private clearLandingTokenOverrides(): void {
    this.clearInlineHyTokens();
    try {
      localStorage.removeItem(THEME_TOKENS_KEY);
    } catch {
      // Storage can be blocked.
    }
    try {
      localStorage.removeItem(LEGACY_LANDING_TOKENS_KEY);
    } catch {
      // Storage can be blocked.
    }
  }

  private syncLandingTokenOverrides(): void {
    this.clearInlineHyTokens();
    let raw: string | null;
    try {
      raw = localStorage.getItem(THEME_TOKENS_KEY);
    } catch {
      return;
    }
    const tokens = parseThemeTokens(raw);
    const style = this.document.documentElement.style;
    for (const [key, value] of Object.entries(tokens)) {
      style.setProperty(key, value);
      this.appliedTokenKeys.add(key);
    }
  }
}

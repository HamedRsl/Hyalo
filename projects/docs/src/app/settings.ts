import { Directionality } from '@angular/cdk/bidi';
import {
  DOCUMENT,
  Injectable,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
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
/** An opt-in visual mode of the library; an empty string is the default Liquid Glass. */
export type ModeChoice = '' | 'monolith' | 'pectin' | 'inkplate' | 'broadsheet';

/** The key the pre-paint script in index.html reads. Keep the names in sync too. */
const MODE_KEY = 'hy-mode';
const MODES: readonly string[] = ['monolith', 'pectin', 'inkplate', 'broadsheet'];

/** The key the pre-paint script in index.html reads. Keep the two in sync. */
const PALETTE_KEY = 'hy-palette';

/**
 * Display settings for trying the kit: theme, palette, direction, motion
 * and fidelity. Writes them to <html> so every component, overlays
 * included, picks them up. The palette is also remembered across visits.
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
  readonly theme = signal<ThemeChoice>('system');
  readonly direction = signal<DirChoice>('ltr');
  readonly motionChoice = signal<MotionChoice>('system');

  /** The mode the picker shows as chosen, before its stylesheet arrives. */
  readonly mode = signal<ModeChoice>('');
  /** The mode that is on the page now. */
  readonly appliedMode = signal<ModeChoice>('');
  /** One entry per mode stylesheet that is loading or loaded. A failed one is removed, so it can retry. */
  private readonly modeSheets = new Map<ModeChoice, Promise<void>>();

  constructor() {
    afterNextRender(() => {
      if (this.adoptMode()) return;
      try {
        const stored = localStorage.getItem(MODE_KEY);
        if (stored && MODES.includes(stored)) this.setMode(stored);
      } catch {
        // Storage can be blocked. The default look stays.
      }
    });
    effect(() => {
      const root = this.document.documentElement;
      const theme = this.theme();
      if (theme === 'system') root.removeAttribute('data-hy-theme');
      else root.setAttribute('data-hy-theme', theme);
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

  setMode(value: string): void {
    const next = MODES.includes(value) ? (value as ModeChoice) : '';
    this.mode.set(next);
    if (!next) return this.applyMode(next);
    // A later pick may have chosen another mode by the time this sheet settles.
    this.modeSheet(next).then(
      () => {
        if (this.mode() === next) this.applyMode(next);
      },
      () => {
        if (this.mode() === next) this.mode.set(this.appliedMode());
      },
    );
  }

  /** The stylesheet of a mode: the one already loading or loaded, or a new request. */
  private modeSheet(mode: ModeChoice): Promise<void> {
    const known = this.modeSheets.get(mode);
    if (known) return known;
    const link = this.document.createElement('link');
    link.id = `hy-mode-${mode}`;
    link.rel = 'stylesheet';
    link.href = `mode-${mode}.css`;
    const sheet = this.trackModeSheet(mode, link);
    this.document.head.append(link);
    return sheet;
  }

  private trackModeSheet(mode: ModeChoice, link: HTMLLinkElement): Promise<void> {
    const sheet = new Promise<void>((resolve, reject) => {
      if (link.sheet) return resolve();
      link.addEventListener('load', () => resolve(), { once: true });
      link.addEventListener(
        'error',
        () => {
          this.modeSheets.delete(mode);
          link.remove();
          reject(new Error(`The ${mode} stylesheet did not load.`));
        },
        { once: true },
      );
    });
    this.modeSheets.set(mode, sheet);
    return sheet;
  }

  private applyMode(mode: ModeChoice): void {
    const root = this.document.documentElement;
    if (mode) root.setAttribute('data-hy-mode', mode);
    else root.removeAttribute('data-hy-mode');
    this.appliedMode.set(mode);
    // Saved only once it is on the page, so a failed pick keeps the previous choice.
    try {
      if (mode) localStorage.setItem(MODE_KEY, mode);
      else localStorage.removeItem(MODE_KEY);
    } catch {
      // Storage can be blocked. The mode still applies for this visit.
    }
  }

  /** Takes over a mode that the pre-paint script in index.html has already put on the page. */
  private adoptMode(): boolean {
    const name = this.document.documentElement.getAttribute('data-hy-mode');
    if (!name || !MODES.includes(name)) return false;
    const link = this.document.getElementById(`hy-mode-${name}`) as HTMLLinkElement | null;
    if (!link) return false;
    const mode = name as ModeChoice;
    this.mode.set(mode);
    // The attribute is already on the page, even while the sheet is still on its way.
    this.appliedMode.set(mode);
    // If the sheet fails, the script in index.html takes the attribute off the page.
    this.trackModeSheet(mode, link).catch(() => {
      if (this.appliedMode() === mode) this.appliedMode.set('');
      if (this.mode() === mode) this.mode.set('');
    });
    return true;
  }

  setPalette(name: HyPaletteName | null): void {
    this.palettes
      .use(name)
      .then(() => {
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
}

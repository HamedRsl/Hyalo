import { HY_CONFIG } from './lib/core/config';
import { Injectable, computed, inject, signal, type Signal } from '@angular/core';
import type { HyMaterial } from './lib/core/axes';
import { pickLocaleMessages, resolveLocale, type HyLocaleMessages } from './locale-text';

/** Scoped preview override; null preserves each component's own material choice. */
@Injectable({ providedIn: 'root' })
export class HyAppearance {
  readonly material = signal<HyMaterial | null>(null);
}

@Injectable({ providedIn: 'root' })
export class HyLocale {
  /** Starts from `provideHyalo({ locale })`; a blank or invalid value starts as English, the same as `setLocale`. */
  readonly locale = signal(resolveLocale(inject(HY_CONFIG).locale));
  /** A blank or invalid value falls back to English instead of throwing. */
  setLocale(value: string): void {
    this.locale.set(resolveLocale(value));
  }
}

/**
 * @internal Resolve labels for one entry point without loading other entry points.
 * The app's `messages` go over the built-in text from broad to narrow: English (skipped for
 * Persian, which has full built-in text), the language, its script or region, then the tag.
 */
export function ɵinjectLocaleMessages<T>(
  messages: HyLocaleMessages<T>,
  locale?: () => string | undefined,
): Signal<T> {
  const globalLocale = inject(HyLocale);
  const entries = (inject(HY_CONFIG).messages ?? []).filter((entry) => entry.defaults === messages);
  return computed(() => {
    const tag = resolveLocale(locale?.() || globalLocale.locale());
    const builtIn = pickLocaleMessages(messages, tag);
    if (!entries.length) return builtIn;
    const { language, script, region, baseName } = new Intl.Locale(tag);
    const layers = new Set([
      language === 'fa' ? language : 'en',
      language,
      script && `${language}-${script}`,
      region && `${language}-${region}`,
      baseName,
      tag,
    ]);
    const text = [...layers].flatMap((layer) =>
      entries.filter((entry) => entry.locale === layer).map((entry) => entry.text),
    );
    return Object.assign({}, builtIn, ...text) as T;
  });
}

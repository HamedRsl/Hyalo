import { isDevMode } from '@angular/core';

const resolvedLocales = new Map<string, string>();
/** The cache is emptied at this size, so a long-running server that receives many different locale strings keeps a small one. */
const maxResolvedLocales = 100;

/** Returns a valid locale tag, or `en` when the value is blank or invalid. Results are cached because search calls this per row. */
export function resolveLocale(locale: string | undefined): string {
  if (!locale) return 'en';
  let resolved = resolvedLocales.get(locale);
  if (resolved === undefined) {
    try {
      resolved = new Intl.Locale(locale).toString();
    } catch {
      resolved = 'en';
    }
    if (resolvedLocales.size >= maxResolvedLocales) resolvedLocales.clear();
    resolvedLocales.set(locale, resolved);
  }
  return resolved;
}

/** Built-in English and Persian text of one component, such as `HY_COPY_MESSAGES`. */
export interface HyLocaleMessages<T> {
  readonly en: T;
  readonly fa: T;
}

/** The text one app adds for one component and one locale. Create it with {@link localeMessages}. */
export interface HyLocaleMessagesEntry {
  readonly locale: string;
  readonly defaults: HyLocaleMessages<object>;
  readonly text: object;
}

/** Picks the Persian text for any `fa` locale and the English text for everything else. */
export function pickLocaleMessages<T>(
  messages: HyLocaleMessages<T>,
  locale: string | undefined,
): T {
  return new Intl.Locale(resolveLocale(locale)).language === 'fa' ? messages.fa : messages.en;
}

/** Drops the keys whose value is `undefined` or `null`, so a label that is not ready yet keeps the built-in text instead of erasing it. A missing labels object counts as empty. */
export function definedLabels<T extends object>(labels: T | null | undefined): Partial<T> {
  return Object.fromEntries(
    Object.entries(labels ?? {}).filter(([, value]) => value !== undefined && value !== null),
  ) as Partial<T>;
}

/**
 * Adds a language to one component, or changes some of its built-in text, for
 * `provideHyalo({ messages })`. Keys left out of a `de-CH` entry come from the `de`
 * entries, then from English; Persian keeps its built-in text. An entry with a blank or
 * invalid locale is ignored, like everywhere else in the kit, with a warning in dev mode.
 *
 * ```ts
 * localeMessages('de', HY_COPY_MESSAGES, { label: 'Kopieren', copiedLabel: 'Kopiert' })
 * ```
 */
export function localeMessages<T extends object>(
  locale: string,
  defaults: HyLocaleMessages<T>,
  text: NoInfer<Partial<T>>,
): HyLocaleMessagesEntry {
  let tag = '';
  try {
    tag = new Intl.Locale(locale).toString();
  } catch {
    if (isDevMode())
      console.warn(`[hyalo] Ignored locale messages for "${locale}", which is not a valid locale.`); // eslint-disable-line no-console
  }
  // An empty tag never equals a resolved locale, so the entry matches no component.
  return { locale: tag, defaults, text: definedLabels(text) };
}

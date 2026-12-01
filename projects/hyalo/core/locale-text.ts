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

/** Picks the Persian text for any `fa` locale and the English text for everything else. */
export function pickLocaleMessages<T>(
  messages: { readonly en: T; readonly fa: T },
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

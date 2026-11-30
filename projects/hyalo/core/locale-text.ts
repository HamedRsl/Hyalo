const resolvedLocales = new Map<string, string>();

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

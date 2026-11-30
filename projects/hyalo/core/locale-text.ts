/** Returns a valid locale tag, or `en` when the value is blank or invalid. */
export function resolveLocale(locale: string | undefined): string {
  if (!locale) return 'en';
  try {
    return new Intl.Locale(locale).toString();
  } catch {
    return 'en';
  }
}

/** Picks the Persian text for any `fa` locale and the English text for everything else. */
export function pickLocaleMessages<T>(
  messages: { readonly en: T; readonly fa: T },
  locale: string | undefined,
): T {
  return new Intl.Locale(resolveLocale(locale)).language === 'fa' ? messages.fa : messages.en;
}

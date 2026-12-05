import { normalizeDigits } from './digits';
import { resolveLocale } from './locale-text';

/**
 * Folds text for matching: digits, case, accents and Persian or Arabic letter variants.
 * Lowercases before removing marks, so locale rules such as Turkish İ to i still apply,
 * and again after, because some compatibility forms decompose to capitals. Dotless ı
 * folds to i like an accent, so Turkish text and ASCII queries match each other.
 * A blank or invalid locale falls back to English instead of throwing.
 */
export function normalizeSearch(value: string, locale?: string): string {
  const safeLocale = locale === undefined ? undefined : resolveLocale(locale);
  return normalizeDigits(value)
    .toLocaleLowerCase(safeLocale)
    .normalize('NFKD')
    .replace(/\u200c/gu, '')
    .replace(/\u0627[\u0653-\u0655]|\u0671/gu, '\u0627')
    .replace(/[\u0300-\u036f]/gu, '')
    .replace(/\u064a/gu, '\u06cc')
    .replace(/\u0643/gu, '\u06a9')
    .toLocaleLowerCase(safeLocale)
    .replace(/\u0131/gu, 'i');
}

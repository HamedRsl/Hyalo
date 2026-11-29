import { normalizeDigits } from './digits';

export function normalizeSearch(value: string, locale?: string): string {
  return normalizeDigits(value)
    .normalize('NFKD')
    .replace(/\u200c/gu, '')
    .replace(/\u0627[\u0653-\u0655]|\u0671/gu, '\u0627')
    .replace(/[\u0300-\u036f]/gu, '')
    .replace(/\u064a/gu, '\u06cc')
    .replace(/\u0643/gu, '\u06a9')
    .toLocaleLowerCase(locale);
}

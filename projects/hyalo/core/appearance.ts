import { HY_CONFIG } from './lib/core/config';
import { Injectable, computed, inject, signal, type Signal } from '@angular/core';
import type { HyMaterial } from './lib/core/axes';
import { pickLocaleMessages, resolveLocale } from './locale-text';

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

/** @internal Resolve labels for one entry point without loading other entry points. */
export function ɵinjectLocaleMessages<T>(
  messages: { readonly en: T; readonly fa: T },
  locale?: () => string | undefined,
): Signal<T> {
  const globalLocale = inject(HyLocale);
  return computed(() => pickLocaleMessages(messages, locale?.() || globalLocale.locale()));
}

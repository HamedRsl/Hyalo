import { HY_CONFIG } from './lib/core/config';
import { Injectable, inject, signal } from '@angular/core';
import type { HyMaterial } from './lib/core/axes';
import { resolveLocale } from './locale-text';

/** Scoped preview override; null preserves each component's own material choice. */
@Injectable({ providedIn: 'root' })
export class HyAppearance {
  readonly material = signal<HyMaterial | null>(null);
}

@Injectable({ providedIn: 'root' })
export class HyLocale {
  readonly locale = signal(inject(HY_CONFIG).locale ?? 'en');
  /** A blank or invalid value falls back to English instead of throwing. */
  setLocale(value: string): void {
    this.locale.set(resolveLocale(value));
  }
}

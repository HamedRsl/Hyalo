import { InjectionToken } from '@angular/core';

let kit: Promise<typeof import('./overlay-kit')> | undefined;

/** @internal Loads the overlay code when the first card on the page is about to open. */
export const OVERLAY_LOADER = new InjectionToken<() => Promise<typeof import('./overlay-kit')>>(
  'OVERLAY_LOADER',
  {
    providedIn: 'root',
    factory: () => () =>
      (kit ??= import('./overlay-kit').catch((error: unknown) => {
        // A failed download should not stick; the next open tries again.
        kit = undefined;
        throw error;
      })),
  },
);

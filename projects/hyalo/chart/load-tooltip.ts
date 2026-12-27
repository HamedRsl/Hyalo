import { InjectionToken } from '@angular/core';

type TooltipPanel = typeof import('./tooltip').HyChartTooltip;
let panel: Promise<TooltipPanel> | undefined;

/** @internal Loads the tooltip and the overlay code it needs. */
export const TOOLTIP_LOADER = new InjectionToken<() => Promise<TooltipPanel>>('TOOLTIP_LOADER', {
  providedIn: 'root',
  factory: () => () =>
    (panel ??= import('./tooltip').then(
      (file) => file.HyChartTooltip,
      (error: unknown) => {
        // A failed download should not stick; the next hover tries again.
        panel = undefined;
        throw error;
      },
    )),
});

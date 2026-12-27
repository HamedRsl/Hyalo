import { CdkConnectedOverlay, type ConnectedPosition } from '@angular/cdk/overlay';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { HyFidelity } from '@hyalo/angular/core';

/** @internal */
export interface HyChartTip {
  readonly x: number;
  readonly y: number;
  readonly title: string;
  readonly lines: readonly string[];
}

/** @internal The tooltip of a chart, in its own file so the overlay code stays out of startup. */
@Component({
  selector: 'hy-chart-tooltip',
  imports: [CdkConnectedOverlay],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './tooltip.html',
  styleUrl: './tooltip.css',
})
export class HyChartTooltip {
  readonly origin = input.required<HTMLElement>();
  readonly tip = input.required<HyChartTip | null>();
  protected readonly fidelityTier = inject(HyFidelity).tier;
  protected readonly positions: ConnectedPosition[] = [
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom' },
  ];
}

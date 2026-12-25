import { ɵinjectLocaleMessages, HyLocale, isRtl } from '@hyalo/angular/core';
import {
  CdkConnectedOverlay,
  CdkOverlayOrigin,
  type ConnectedPosition,
} from '@angular/cdk/overlay';
import { HyFidelity } from '@hyalo/angular/core';
import {
  DOCUMENT,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  InjectionToken,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  signal,
  untracked,
  viewChild,
  output,
  type InputSignal,
} from '@angular/core';
import type {
  Chart,
  ChartOptions,
  ChartDataset,
  ChartEvent,
  ActiveElement,
  Plugin,
} from 'chart.js';

export const HY_CHART_MESSAGES = {
  en: {
    tableLabel: 'View chart data',
    unavailable: 'Chart unavailable. The data is available below.',
    retry: 'Retry chart',
    labelColumn: 'Label',
    dataSuffix: 'data',
    dataPrefix: '',
  },
  fa: {
    tableLabel: 'نمایش داده‌های نمودار',
    unavailable: 'نمودار در دسترس نیست. داده‌ها در پایین صفحه آمده‌اند.',
    retry: 'تلاش دوباره برای نمایش نمودار',
    labelColumn: 'برچسب',
    dataSuffix: 'داده‌ها',
    dataPrefix: 'داده‌های ',
  },
};
function mergeChartOptions(base: ChartOptions, override: ChartOptions): ChartOptions {
  const merge = (
    left: Record<string, unknown>,
    right: Record<string, unknown>,
  ): Record<string, unknown> => {
    const result = { ...left };
    for (const [key, value] of Object.entries(right)) {
      const previous = result[key];
      result[key] =
        value &&
        previous &&
        Object.getPrototypeOf(value) === Object.prototype &&
        Object.getPrototypeOf(previous) === Object.prototype
          ? merge(previous as Record<string, unknown>, value as Record<string, unknown>)
          : value;
    }
    return result;
  };
  return merge(
    base as Record<string, unknown>,
    override as Record<string, unknown>,
  ) as ChartOptions;
}
export interface HyChartSeries {
  readonly label: string;
  readonly values: readonly (number | null)[];
  /** Coordinates for scatter/bubble charts; numeric values remain the accessible fallback. */
  readonly points?: readonly { x: number; y: number; r?: number }[];
  readonly options?: Partial<ChartDataset>;
}
export interface HyChartData {
  readonly labels: readonly string[];
  readonly series: readonly HyChartSeries[];
}
export type HyChartType =
  'line' | 'area' | 'bar' | 'doughnut' | 'pie' | 'radar' | 'polarArea' | 'scatter' | 'bubble';
let engine: Promise<typeof import('./engine')> | undefined;
const loadEngine = (): Promise<typeof import('./engine')> =>
  (engine ??= import('./engine').catch((error: unknown) => {
    engine = undefined;
    throw error;
  }));
/** Override to provide a compatible Chart.js loader, for example from a shared app chunk. */
export const HY_CHART_LOADER = new InjectionToken<() => Promise<typeof import('./engine')>>(
  'HY_CHART_LOADER',
  { providedIn: 'root', factory: () => loadEngine },
);
// A chart is prewarmed 150px outside the viewport, unlike ordinary motion visibility.
// Share the observer only with charts in the same document, retaining that exact margin.
interface ChartVisibilityPool {
  readonly observer: IntersectionObserver;
  readonly targets: Map<Element, (visible: boolean) => void>;
  deliver(entries: readonly IntersectionObserverEntry[]): void;
}
const chartVisibility = new WeakMap<Document, ChartVisibilityPool>();
function observeChartVisibility(
  host: HTMLElement,
  changed: (visible: boolean) => void,
): (() => void) | undefined {
  const doc = host.ownerDocument;
  const Observer = doc.defaultView?.IntersectionObserver;
  if (!Observer) {
    changed(true);
    return undefined;
  }
  let pool = chartVisibility.get(doc);
  if (!pool) {
    const targets = new Map<Element, (visible: boolean) => void>();
    const deliver = (entries: readonly IntersectionObserverEntry[]): void => {
      for (const entry of entries) targets.get(entry.target)?.(entry.isIntersecting);
    };
    pool = { targets, deliver, observer: new Observer(deliver, { rootMargin: '150px' }) };
    chartVisibility.set(doc, pool);
  }
  const state = pool;
  state.targets.set(host, changed);
  state.observer.observe(host);
  return () => {
    if (!state.targets.delete(host)) return;
    // Preserve queued records for other charts before removing the departed target.
    state.deliver(state.observer.takeRecords());
    if (state.targets.size) state.observer.unobserve(host);
    else {
      state.observer.disconnect();
      chartVisibility.delete(doc);
    }
  };
}
@Component({
  selector: 'hy-chart',
  imports: [CdkConnectedOverlay, CdkOverlayOrigin],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './chart.html',
  styleUrl: './chart.css',
})
export class HyChart {
  protected readonly localeMessages = ɵinjectLocaleMessages(HY_CHART_MESSAGES, () => this.locale());
  readonly data = input.required<HyChartData>();
  readonly type = input<HyChartType>('line');
  readonly label = input.required<string>();
  readonly summary = input('');
  readonly locale = input<string>();
  readonly options: InputSignal<ChartOptions> = input<ChartOptions>({});
  readonly plugins: InputSignal<readonly Plugin[]> = input<readonly Plugin[]>([]);
  readonly dataPointSelected = output<{ event: ChartEvent; elements: readonly ActiveElement[] }>();
  private readonly globalLocale = inject(HyLocale);
  private readonly effectiveLocale = computed(() => this.locale() ?? this.globalLocale.locale());
  readonly tableLabel = input<string>();
  protected readonly error = signal(false);
  protected readonly tooltip = signal<{
    x: number;
    y: number;
    title: string;
    lines: readonly string[];
  } | null>(null);
  protected readonly tooltipPositions: ConnectedPosition[] = [
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom' },
  ];
  private readonly fidelity = inject(HyFidelity);
  protected readonly fidelityTier = this.fidelity.tier;
  private readonly visible = signal(false);
  private readonly theme = signal(0);
  private readonly restart = signal(0);
  private rendered: readonly unknown[] | undefined;
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly palette = viewChild<ElementRef<HTMLElement>>('palette');
  private readonly document = inject(DOCUMENT);
  private readonly load = inject(HY_CHART_LOADER);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private chart: Chart | undefined;
  private generation = 0;
  private destroyed = false;
  private readonly formatter = computed(() => new Intl.NumberFormat(this.effectiveLocale()));
  readonly rows = computed(() =>
    this.data().labels.map((label, index) => ({
      label,
      values: this.data().series.map((series) => {
        const value = series.values[index];
        return value == null || !Number.isFinite(value) ? '–' : this.formatter().format(value);
      }),
    })),
  );
  constructor() {
    let releaseVisibility: (() => void) | undefined, mutation: MutationObserver | undefined;
    let media: MediaQueryList | undefined;
    const changed = (): void => this.theme.update((value) => value + 1);
    afterNextRender(() => {
      releaseVisibility = observeChartVisibility(this.host.nativeElement, (visible) =>
        this.visible.set(visible),
      );
      mutation = new MutationObserver(changed);
      for (
        let element: HTMLElement | null = this.host.nativeElement;
        element;
        element = element.parentElement
      ) {
        mutation.observe(element, {
          attributes: true,
          attributeFilter: [
            'class',
            'style',
            'dir',
            'lang',
            'data-hy-theme',
            'data-hy-palette',
            'data-hy-fidelity',
          ],
        });
      }
      media = this.document.defaultView?.matchMedia('(prefers-color-scheme: dark)');
      media?.addEventListener('change', changed);
    });
    afterRenderEffect(() => {
      const data = this.data(),
        type = this.type(),
        locale = this.effectiveLocale();
      this.theme();
      this.options();
      this.plugins();
      this.fidelity.tier();
      this.restart();
      if (!this.visible()) return;
      untracked(() => void this.render(data, type, locale));
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.generation++;
      releaseVisibility?.();
      mutation?.disconnect();
      media?.removeEventListener('change', changed);
      this.tooltip.set(null);
      this.chart?.destroy();
      this.chart = undefined;
    });
  }
  protected retry(): void {
    this.reinitialize();
  }
  getCanvas(): HTMLCanvasElement | null {
    return this.destroyed ? null : (this.canvas()?.nativeElement ?? null);
  }
  toBase64Image(type?: string, quality?: number): string | undefined {
    return this.chart?.toBase64Image(type, quality);
  }
  refresh(): void {
    this.chart?.update();
  }
  reinitialize(): void {
    this.restart.update((value) => value + 1);
  }
  private async render(data: HyChartData, type: HyChartType, locale: string): Promise<void> {
    const generation = ++this.generation;
    try {
      const canvas = this.canvas()?.nativeElement,
        palette = this.palette()?.nativeElement,
        view = this.document.defaultView;
      if (!canvas || !palette || !view) return;
      const colors = [...palette.children].map((element) => view.getComputedStyle(element).color);
      const ink = view.getComputedStyle(palette).color,
        border = view.getComputedStyle(palette).borderBlockStartColor;
      const rtl = isRtl(this.host.nativeElement);
      const options = this.options();
      const plugins = this.plugins();
      // A host/ancestor mutation can change chart tokens, but unrelated classes should
      // not discard a live chart or tooltip. Explicit reinitialize always rebuilds it.
      const next = [
        canvas,
        data,
        type,
        locale,
        options,
        plugins,
        this.fidelity.tier(),
        this.restart(),
        rtl,
        ink,
        border,
        ...colors,
      ];
      if (
        this.chart &&
        this.rendered?.length === next.length &&
        next.every((value, index) => Object.is(value, this.rendered?.[index]))
      )
        return;
      const kit = await this.load();
      if (this.destroyed || generation !== this.generation || !this.visible()) return;
      const datasets = data.series.map((series, index) => ({
        label: series.label,
        data:
          (type === 'scatter' || type === 'bubble') && series.points
            ? [...series.points]
            : data.labels.map((_, i) => {
                const value = series.values[i];
                return value != null && Number.isFinite(value) ? value : null;
              }),
        borderColor: colors[index % colors.length],
        backgroundColor:
          type === 'doughnut'
            ? data.labels.map((_, i) => colors[i % colors.length])
            : type === 'area'
              ? (context: { chart: Chart }) => {
                  const area = context.chart.chartArea;
                  if (!area) return colors[index % colors.length];
                  const gradient = context.chart.ctx.createLinearGradient(
                    0,
                    area.top,
                    0,
                    area.bottom,
                  );
                  const color = colors[index % colors.length] ?? 'transparent';
                  gradient.addColorStop(0, color);
                  gradient.addColorStop(1, 'transparent');
                  return gradient;
                }
              : colors[index % colors.length],
        borderWidth: 2,
        pointRadius: 2,
        tension: 0.25,
        fill: type === 'area',
        ...series.options,
      }));
      this.tooltip.set(null);
      this.chart?.destroy();
      this.chart = undefined;
      this.chart = new kit.Chart(canvas, {
        type: type === 'area' ? 'line' : type,
        data: { labels: [...data.labels], datasets },
        plugins: [...plugins],
        options: mergeChartOptions(
          {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            locale,
            plugins: {
              legend: {
                display: data.series.length > 1 || type === 'doughnut',
                rtl,
                textDirection: rtl ? 'rtl' : 'ltr',
                labels: { color: ink, usePointStyle: true },
              },
              tooltip: {
                enabled: false,
                external: ({ tooltip }) => {
                  if (!tooltip.opacity) {
                    this.tooltip.set(null);
                    return;
                  }
                  this.tooltip.set({
                    x: tooltip.caretX,
                    y: tooltip.caretY - 8,
                    title: tooltip.title?.join(' ') ?? '',
                    lines: tooltip.dataPoints.map(
                      (point) => `${point.dataset.label ?? ''}: ${point.formattedValue}`,
                    ),
                  });
                },
              },
            },
            ...(type === 'doughnut' || type === 'pie' || type === 'radar' || type === 'polarArea'
              ? {}
              : {
                  scales: {
                    x: {
                      ticks: { color: ink, maxRotation: 0, autoSkip: true },
                      grid: { display: false },
                    },
                    y: { ticks: { color: ink }, grid: { color: border }, beginAtZero: true },
                  },
                }),
          },
          {
            ...options,
            onClick: (event, elements, chart) => {
              if (elements.length) this.dataPointSelected.emit({ event, elements });
              this.options().onClick?.(event, elements, chart);
            },
          },
        ),
      });
      this.rendered = next;
      this.error.set(false);
    } catch {
      if (!this.destroyed && generation === this.generation) this.error.set(true);
    }
  }
}

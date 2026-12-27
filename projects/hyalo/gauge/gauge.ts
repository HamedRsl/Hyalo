import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  booleanAttribute,
  computed,
  inject,
  input,
} from '@angular/core';
import {
  HyLocale,
  resolveLocale,
  ɵinjectLocaleMessages,
  type HyTone,
  type ɵHyMeasurement,
  ɵnormalizeMeasurement,
} from '@hyalo/angular/core';
import { gaugeArc, pointOnGauge } from './geometry';

export const HY_GAUGE_MESSAGES = {
  en: {
    emptyLabel: 'No reading',
  },
  fa: {
    emptyLabel: 'بدون مقدار',
  },
};

/** The visible share of a gauge that counts as its first view. */
const FIRST_VIEW_RATIO = 0.01;

export interface HyGaugeBand {
  /** Inclusive upper bound. Supply translated threshold wording through valueText. */
  readonly to: number;
  readonly tone: HyTone;
}
@Component({
  selector: 'hy-gauge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './gauge.html',
  styleUrl: './gauge.css',
  host: {
    '[attr.role]': 'reading().value === null ? "img" : "meter"',
    '[attr.aria-label]': 'accessibleLabel()',
    '[attr.aria-valuemin]': 'reading().value === null ? null : reading().min',
    '[attr.aria-valuemax]': 'reading().value === null ? null : reading().max',
    '[attr.aria-valuenow]': 'reading().value',
    '[attr.aria-valuetext]': 'reading().value === null ? null : valueText() || formatted()',
    '[attr.data-tone]': 'effectiveTone()',
    '[attr.data-variant]': 'variant()',
    '[style.--_start.deg]': 'angles().start',
  },
})
export class HyGauge {
  private readonly globalLocale = inject(HyLocale);
  readonly label = input.required<string>();
  readonly value = input.required<number | null>();
  readonly min = input(0);
  readonly max = input(100);
  readonly variant = input<'radial' | 'semicircle'>('radial');
  readonly tone = input<HyTone>('primary');
  readonly bands = input<readonly HyGaugeBand[]>([]);
  readonly ticks = input(5);
  readonly needle = input(false, { transform: booleanAttribute });
  readonly showRange = input(true, { transform: booleanAttribute });
  readonly locale = input<string>();
  readonly format = input<Intl.NumberFormatOptions>({ maximumFractionDigits: 1 });
  readonly unit = input('');
  readonly valueText = input('');
  /** Overrides the localized missing-reading label. */
  readonly emptyLabel = input<string>();
  private readonly text = ɵinjectLocaleMessages(HY_GAUGE_MESSAGES, () => this.locale());
  private readonly missingReading = computed(() => this.emptyLabel() ?? this.text().emptyLabel);
  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    // data-view drives the fill from zero: 'waiting' holds the dial empty until it is first seen.
    afterNextRender(() => {
      if (typeof IntersectionObserver === 'undefined') return;
      host.dataset['view'] = 'waiting';
      // The observer also sees clipping by a scroll container, which the window rectangle misses.
      // The threshold keeps a gauge that only touches the edge of its container waiting.
      const observer = new IntersectionObserver(
        (entries) => {
          if (!entries.some((entry) => entry.intersectionRatio >= FIRST_VIEW_RATIO)) return;
          // A gauge without a size reports a full ratio, and none again once it expands in place.
          if (resize && !hasSize()) {
            resize.observe(host);
            return;
          }
          host.dataset['view'] = 'entered';
          stop();
        },
        { threshold: FIRST_VIEW_RATIO },
      );
      // Layout size, so a gauge that only a transform scales to zero does not wait for a resize.
      const hasSize = (): boolean => host.offsetWidth > 0 && host.offsetHeight > 0;
      const resize =
        typeof ResizeObserver === 'undefined'
          ? null
          : new ResizeObserver(() => {
              if (!hasSize()) return;
              resize?.disconnect();
              // Observing again makes the browser report the current intersection.
              observer.unobserve(host);
              observer.observe(host);
            });
      const stop = (): void => {
        observer.disconnect();
        resize?.disconnect();
      };
      observer.observe(host);
      destroyRef.onDestroy(stop);
    });
  }
  protected readonly reading = computed<ɵHyMeasurement>(() =>
    ɵnormalizeMeasurement(this.value(), this.min(), this.max()),
  );
  protected readonly formatter = computed(
    () =>
      new Intl.NumberFormat(
        resolveLocale(this.locale() || this.globalLocale.locale()),
        this.format(),
      ),
  );
  protected readonly formatted = computed(() => {
    const value = this.reading().value;
    return value === null
      ? this.missingReading()
      : this.formatter().format(value) + (this.unit() ? ' ' + this.unit() : '');
  });
  protected readonly accessibleLabel = computed(() =>
    this.reading().value === null ? this.label() + ': ' + this.missingReading() : this.label(),
  );
  protected readonly effectiveTone = computed(() => {
    const value = this.reading().value;
    if (value === null) return 'neutral';
    return (
      [...this.bands()]
        .filter((band) => Number.isFinite(band.to))
        .sort((a, b) => a.to - b.to)
        .find((band) => value <= band.to)?.tone ?? this.tone()
    );
  });
  protected readonly angles = computed(() =>
    this.variant() === 'semicircle' ? { start: -90, sweep: 180 } : { start: -135, sweep: 270 },
  );
  protected readonly track = computed(() => gaugeArc(this.angles().start, this.angles().sweep));
  protected readonly turn = computed(
    () => this.angles().start + this.angles().sweep * this.reading().fraction,
  );
  protected readonly marks = computed(() => {
    const count = Number.isFinite(this.ticks())
      ? Math.min(20, Math.max(0, Math.trunc(this.ticks())))
      : 0;
    if (count === 0) return [];
    return Array.from({ length: count + 1 }, (_, index) => {
      const angle = this.angles().start + (this.angles().sweep * index) / count;
      return { inner: pointOnGauge(angle, 44), outer: pointOnGauge(angle, 47) };
    });
  });
  protected readonly minText = computed(() => this.formatter().format(this.reading().min));
  protected readonly maxText = computed(() => this.formatter().format(this.reading().max));
}

import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  CdkVirtualForOf,
  CdkVirtualScrollViewport,
  CdkFixedSizeVirtualScroll,
} from '@angular/cdk/scrolling';
import type { ListRange } from '@angular/cdk/collections';
import { ɵinjectLocaleMessages } from '@hyalo/angular/core';
/** Template values provided to an item in the fixed-size CDK viewport. */
export interface HyVirtualScrollerItemContext<T> {
  readonly $implicit: T;
  readonly index: number;
  readonly count: number;
  readonly first: boolean;
  readonly last: boolean;
  readonly even: boolean;
  readonly odd: boolean;
}

/** @deprecated Use HyVirtualScrollerItemContext instead. */
export type HyVirtualItemContext<T> = HyVirtualScrollerItemContext<T>;
/** Built-in text of the virtual scroller. Pass any subset to `labels` to replace it. */
export interface HyVirtualScrollerLabels {
  readonly retry: string;
}
interface VirtualScrollerMessages extends HyVirtualScrollerLabels {
  readonly label: string;
  readonly emptyLabel: string;
  readonly loadingLabel: string;
}
export const HY_VIRTUAL_SCROLLER_MESSAGES = {
  en: {
    label: 'Scrollable items',
    emptyLabel: 'No items',
    loadingLabel: 'Loading items',
    retry: 'Retry',
  },
  fa: {
    label: 'فهرست قابل پیمایش',
    emptyLabel: 'موردی وجود ندارد',
    loadingLabel: 'در حال بارگیری موارد',
    retry: 'تلاش دوباره',
  },
} satisfies Record<string, VirtualScrollerMessages>;
@Component({
  selector: 'hy-virtual-scroller',
  imports: [NgTemplateOutlet, CdkVirtualForOf, CdkVirtualScrollViewport, CdkFixedSizeVirtualScroll],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './virtual-scroller.html',
  styleUrls: ['../internal/compact-base.css', './virtual-scroller.css'],
})
export class HyVirtualScroller<T> {
  readonly items = input.required<readonly T[]>();
  readonly itemSize = input(48);
  readonly height = input(360);
  readonly orientation = input<'vertical' | 'horizontal'>('vertical');
  readonly minBufferPx = input(100);
  readonly maxBufferPx = input(240);
  readonly templateCacheSize = input(20);
  readonly appendOnly = input(false);
  readonly itemTemplate = input.required<TemplateRef<HyVirtualScrollerItemContext<T>>>();
  readonly itemLabel = input.required<(item: T) => string>();
  readonly trackBy = input.required<(item: T) => string | number>();
  /** Accessible name of the list. Defaults to the localized "Scrollable items". */
  readonly label = input<string>();
  readonly loading = input(false);
  readonly error = input('');
  /** Defaults to the localized "No items". */
  readonly emptyLabel = input<string>();
  /** Defaults to the localized "Loading items". */
  readonly loadingLabel = input<string>();
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  readonly labels = input<Partial<HyVirtualScrollerLabels>>({});
  readonly fallbackCount = input(12);
  readonly rangeChanged = output<ListRange>();
  readonly indexChanged = output<number>();
  readonly retryRequested = output<void>();
  private readonly destroy = inject(DestroyRef);
  private readonly messages = ɵinjectLocaleMessages(HY_VIRTUAL_SCROLLER_MESSAGES, () =>
    this.locale(),
  );
  protected readonly text = computed(() => {
    const messages = this.messages();
    return {
      ...messages,
      ...this.labels(),
      label: this.label() ?? messages.label,
      emptyLabel: this.emptyLabel() ?? messages.emptyLabel,
      loadingLabel: this.loadingLabel() ?? messages.loadingLabel,
    };
  });
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly viewport = viewChild(CdkVirtualScrollViewport);
  protected readonly ready = signal(false);
  protected readonly baseline = computed(() =>
    this.items()
      .slice(0, Math.max(1, this.fallbackCount()))
      .map((item) => ({ key: this.trackBy()(item), label: this.itemLabel()(item) })),
  );
  protected readonly key = computed(() => {
    const track = this.trackBy();
    return (_index: number, item: T): string | number => track(item);
  });
  protected readonly size = computed(() => {
    const size = this.itemSize();
    if (!Number.isFinite(size) || size <= 0) throw new RangeError('itemSize must be positive');
    return size;
  });
  constructor() {
    afterNextRender(() => {
      this.ready.set(true);
      const viewport = this.viewport();
      const subscription = viewport?.renderedRangeStream.subscribe((range) =>
        this.rangeChanged.emit(range),
      );
      this.destroy.onDestroy(() => subscription?.unsubscribe());
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(() => this.viewport()?.checkViewportSize());
        observer.observe(this.element);
        this.destroy.onDestroy(() => observer.disconnect());
      }
    });
    afterRenderEffect(() => {
      this.height();
      this.orientation();
      if (this.ready()) this.viewport()?.checkViewportSize();
    });
  }
  scrollToIndex(index: number, behavior: ScrollBehavior = 'auto'): void {
    this.viewport()?.scrollToIndex(
      Math.min(Math.max(0, Math.trunc(index)), Math.max(0, this.items().length - 1)),
      behavior,
    );
  }
  scrollToOffset(offset: number, behavior: ScrollBehavior = 'auto'): void {
    this.viewport()?.scrollToOffset(Math.max(0, offset), behavior);
  }
  scrollToEnd(): void {
    this.scrollToIndex(this.items().length - 1);
  }
  checkViewportSize(): void {
    this.viewport()?.checkViewportSize();
  }
  measureScrollOffset(): number {
    return this.viewport()?.measureScrollOffset() ?? 0;
  }
  getRenderedRange(): ListRange {
    return this.viewport()?.getRenderedRange() ?? { start: 0, end: this.baseline().length };
  }
}

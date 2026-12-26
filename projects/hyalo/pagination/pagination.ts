import { HySelect } from '@hyalo/angular/select';
import {
  ɵinjectLocaleMessages,
  HyLocale,
  normalizeDigits,
  resolveLocale,
} from '@hyalo/angular/core';
import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  input,
  model,
} from '@angular/core';
import { inject } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
const positive = (value: number): number =>
  Number.isFinite(value) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(1, Math.floor(value))) : 1;
// Keep visible page links bounded even when remote configuration is malformed.
const MAX_SIBLINGS = 100;
const nonnegativeCount = (value: number): number =>
  Number.isFinite(value) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.floor(value))) : 0;
export const HY_PAGINATION_MESSAGES = {
  en: {
    pageSizeLabel: 'Items per page',
    jumpLabel: 'Go to page',
    page: 'Page',
    label: 'Pagination',
    previousLabel: 'Previous page',
    nextLabel: 'Next page',
  },
  fa: {
    pageSizeLabel: 'تعداد در هر صفحه',
    jumpLabel: 'رفتن به صفحه',
    page: 'صفحه',
    label: 'صفحه‌بندی',
    previousLabel: 'صفحهٔ قبل',
    nextLabel: 'صفحهٔ بعد',
  },
};

@Component({
  selector: 'hy-pagination',
  imports: [NgTemplateOutlet, HySelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pagination.html',
  styleUrl: './pagination.css',
})
export class HyPagination {
  readonly page = model(1);
  readonly total = input.required<number>();
  readonly pageSize = model(10);
  readonly pageSizes = input<readonly number[]>([]);
  readonly disabled = input(false);
  protected readonly pageSizeOptions = computed(() => {
    const format = new Intl.NumberFormat(this.effectiveLocale());
    return this.pageSizes().map((value) => ({ value, label: format.format(value) }));
  });
  protected selectPageSize(value: number | null): void {
    if (value !== null) this.changePageSize(value);
  }
  readonly showJump = input(false);
  readonly showFirstLast = input(true);
  readonly showLinks = input(true);
  /** Number of neighboring links on either side, rounded down and capped at 100. Infinity means the cap. */
  readonly siblingCount = input(1);
  private readonly siblings = computed(() =>
    this.siblingCount() === Infinity
      ? MAX_SIBLINGS
      : Math.min(MAX_SIBLINGS, nonnegativeCount(this.siblingCount())),
  );
  private readonly totalCount = computed(() => nonnegativeCount(this.total()));
  readonly pageSizeLabel = input<string>();
  readonly jumpLabel = input<string>();
  readonly pageLabel = input<(page: string) => string>();
  protected pageDescription(page: string): string {
    return this.pageLabel()?.(page) ?? this.messages().page + ' ' + page;
  }
  readonly reportTemplate = input<TemplateRef<HyPaginationReport>>();
  readonly report = computed<HyPaginationReport>(() => ({
    $implicit: this.current(),
    page: this.current(),
    pageCount: this.pageCount(),
    total: this.totalCount(),
    first: this.totalCount() > 0 ? (this.current() - 1) * positive(this.pageSize()) + 1 : 0,
    last: Math.min(this.totalCount(), this.current() * positive(this.pageSize())),
  }));
  changePageSize(size: number): void {
    if (this.disabled() || !Number.isFinite(size) || size < 1) return;
    const first = (this.current() - 1) * positive(this.pageSize());
    this.pageSize.set(positive(size));
    this.page.set(Math.floor(first / positive(size)) + 1);
  }
  readonly locale = input<string>();
  private readonly globalLocale = inject(HyLocale);
  private readonly effectiveLocale = computed(() =>
    resolveLocale(this.locale() ?? this.globalLocale.locale()),
  );
  protected readonly messages = ɵinjectLocaleMessages(HY_PAGINATION_MESSAGES, () =>
    this.effectiveLocale(),
  );
  readonly label = input<string>();
  readonly previousLabel = input<string>();
  readonly nextLabel = input<string>();
  readonly pageCount = computed(() =>
    Math.max(
      1,
      Math.min(Number.MAX_SAFE_INTEGER, Math.ceil(this.totalCount() / positive(this.pageSize()))),
    ),
  );
  readonly current = computed(() => Math.min(this.pageCount(), positive(this.page())));
  readonly pages = computed(() => {
    const current = this.current(),
      last = this.pageCount(),
      set = new Set<number>(this.showFirstLast() ? [1, last] : []);
    for (
      let n = Math.max(1, current - this.siblings());
      n <= Math.min(last, current + this.siblings());
      n++
    )
      set.add(n);
    const nums = [...set].sort((a, b) => a - b),
      result: ({ value: number; label: string } | null)[] = [];
    const fmt = new Intl.NumberFormat(this.effectiveLocale());
    let previous = 0;
    for (const value of nums) {
      if (previous && value - previous > 1) result.push(null);
      result.push({ value, label: fmt.format(value) });
      previous = value;
    }
    return result;
  });
  protected jumpToPage(field: HTMLInputElement): void {
    const page = normalizeDigits(field.value.trim());
    if (/^[0-9]+$/u.test(page)) this.go(Number(page));
    field.value = String(this.current());
  }

  go(page: number): void {
    if (this.disabled() || !Number.isFinite(page)) return;
    const next = Math.min(this.pageCount(), positive(page));
    if (next !== this.current()) this.page.set(next);
  }
}

export interface HyPaginationReport {
  readonly $implicit: number;
  readonly page: number;
  readonly pageCount: number;
  readonly first: number;
  readonly last: number;
  readonly total: number;
}

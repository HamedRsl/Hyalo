import type { HyGridConfig, HyGridLabels } from './grid-model';

interface GridMessages {
  readonly status: Required<
    Pick<
      HyGridConfig,
      'emptyLabel' | 'loadingLabel' | 'errorLabel' | 'searchLabel' | 'selectionLabel'
    >
  >;
  readonly labels: HyGridLabels;
}

const GRID_MESSAGES = {
  en: {
    status: {
      emptyLabel: 'No results',
      loadingLabel: 'Loading rows',
      errorLabel: 'Could not load rows',
      searchLabel: 'Search rows',
      selectionLabel: 'Select rows on this page',
    },
    labels: {
      reset: 'Reset',
      exportCsv: 'Export CSV',
      exportLoadedPage: 'Export loaded page as CSV',
      exportLoadedSelection: 'Export loaded selection as CSV',
      columns: 'Columns',
      earlier: 'Earlier',
      later: 'Later',
      moveEarlier: (label) => `Move ${label} earlier`,
      moveLater: (label) => `Move ${label} later`,
      retry: 'Retry',
      drag: (label) => `Drag ${label}`,
      reorderColumn: 'Reorder column',
      resize: (label) => `Resize ${label}`,
      filter: (label) => `Filter ${label}`,
      select: (label) => `Select ${label}`,
      row: 'Row',
      emptyGroup: 'Empty',
      expandGroup: (label, count) => `Expand ${label} (${count})`,
      collapseGroup: (label, count) => `Collapse ${label} (${count})`,
      rowCount: (count) => `${count} rows`,
      saving: 'Saving',
      saveEdit: 'Save edit',
      cancelEdit: 'Cancel edit',
      invalidNumber: 'Enter a valid number.',
      rowChanged: 'The row changed while saving. Cancel and try again.',
      saveFailed: 'Could not save. Try again.',
      gridPages: 'Grid pages',
      first: 'First',
      previous: 'Previous',
      next: 'Next',
      last: 'Last',
      pageReport: (page, total) => `Page ${page} of ${total}`,
      rows: 'Rows',
      rowsPerPage: 'Rows per page',
    },
  },
  fa: {
    status: {
      emptyLabel: 'نتیجه‌ای یافت نشد',
      loadingLabel: 'در حال بارگیری ردیف‌ها',
      errorLabel: 'ردیف‌ها بارگیری نشدند',
      searchLabel: 'جست‌وجوی ردیف‌ها',
      selectionLabel: 'انتخاب ردیف‌های این صفحه',
    },
    labels: {
      reset: 'بازنشانی',
      exportCsv: 'خروجی CSV',
      exportLoadedPage: 'خروجی CSV از صفحهٔ بارگذاری‌شده',
      exportLoadedSelection: 'خروجی CSV از انتخاب‌های بارگذاری‌شده',
      columns: 'ستون‌ها',
      earlier: 'جلوتر',
      later: 'عقب‌تر',
      moveEarlier: (label) => `انتقال ${label} به موقعیت جلوتر`,
      moveLater: (label) => `انتقال ${label} به موقعیت عقب‌تر`,
      retry: 'تلاش دوباره',
      drag: (label) => `کشیدن ${label}`,
      reorderColumn: 'تغییر ترتیب ستون',
      resize: (label) => `تغییر اندازهٔ ${label}`,
      filter: (label) => `فیلتر ${label}`,
      select: (label) => `انتخاب ${label}`,
      row: 'ردیف',
      emptyGroup: 'خالی',
      expandGroup: (label, count) => `باز کردن ${label} (${count})`,
      collapseGroup: (label, count) => `بستن ${label} (${count})`,
      rowCount: (count) => `${count} ردیف`,
      saving: 'در حال ذخیره',
      saveEdit: 'ذخیرهٔ ویرایش',
      cancelEdit: 'لغو ویرایش',
      invalidNumber: 'یک عدد معتبر وارد کنید.',
      rowChanged: 'ردیف هنگام ذخیره تغییر کرد. ویرایش را لغو کنید و دوباره تلاش کنید.',
      saveFailed: 'ذخیره انجام نشد. دوباره تلاش کنید.',
      gridPages: 'صفحه‌های جدول',
      first: 'اولین',
      previous: 'قبلی',
      next: 'بعدی',
      last: 'آخرین',
      pageReport: (page, total) => `صفحهٔ ${page} از ${total}`,
      rows: 'ردیف‌ها',
      rowsPerPage: 'ردیف‌ها در هر صفحه',
    },
  },
} satisfies Record<string, GridMessages>;

/** Labels and announcement formatters used by the grid. */
export const HY_DATA_GRID_MESSAGES = { en: GRID_MESSAGES.en.labels, fa: GRID_MESSAGES.fa.labels };

/** Page-level status and control names used by the grid. */
export const HY_DATA_GRID_STATUS_MESSAGES = {
  en: GRID_MESSAGES.en.status,
  fa: GRID_MESSAGES.fa.status,
};

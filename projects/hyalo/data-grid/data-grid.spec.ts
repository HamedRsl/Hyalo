import { TestBed } from '@angular/core/testing';
import { HyDataGrid } from './data-grid';
import { HyLocale, localeMessages, provideHyalo } from '@hyalo/angular/core';
import { HY_DATA_GRID_MESSAGES, HY_DATA_GRID_STATUS_MESSAGES } from './grid-labels';
import { encodeHyGridState } from './grid-model';
import { createHyGridView, decodeHyGridView, encodeHyGridView } from './grid-views';
interface Row {
  readonly id: number;
  readonly name: string;
}
function fixture() {
  const f = TestBed.createComponent(HyDataGrid<Row>);
  f.componentRef.setInput('caption', 'Projects');
  f.componentRef.setInput('rowKey', (row: Row) => row.id);
  f.componentRef.setInput('data', [
    { id: 1, name: 'B' },
    { id: 2, name: 'A' },
  ]);
  f.componentRef.setInput('columns', [
    {
      id: 'name',
      header: 'Name',
      cell: (row: Row) => row.name,
      sortable: true,
      write: (row: Row, value: unknown) => ({ ...row, name: String(value) }),
    },
  ]);
  return f;
}
describe('HyDataGrid', () => {
  it('keeps formatted cell content stable through selection and column resize', async () => {
    const f = fixture(),
      format = vi.fn((value: unknown) => String(value).toUpperCase());
    f.componentRef.setInput(
      'data',
      Array.from({ length: 250 }, (_, id) => ({ id, name: 'row ' + id })),
    );
    f.componentRef.setInput('config', { pagination: false, selectionMode: 'multiple' });
    f.componentRef.setInput('columns', [
      { id: 'name', header: 'Name', cell: (row: Row) => row.name, format, pinned: 'start' },
    ]);
    await f.whenStable();
    expect(format).toHaveBeenCalledTimes(250);
    const el = f.nativeElement as HTMLElement;
    f.componentInstance.toggleRow(0);
    await f.whenStable();
    expect(el.querySelector('[data-row-key="number:0"]')?.getAttribute('aria-selected')).toBe(
      'true',
    );
    f.componentInstance.columnWidths.set({ name: 240 });
    await f.whenStable();
    expect(format).toHaveBeenCalledTimes(250);
    expect(
      (el.querySelector('[data-row-key="number:0"]') as HTMLElement).style.gridTemplateColumns,
    ).toContain('240px');
    expect(el.querySelector('[data-row-key="number:0"]')?.textContent).toContain('ROW 0');
  });

  it('resolves app status and control labels before applying instance config', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHyalo({
          locale: 'de-AT',
          messages: [
            localeMessages('de', HY_DATA_GRID_MESSAGES, { reset: 'Zurücksetzen' }),
            localeMessages('de', HY_DATA_GRID_STATUS_MESSAGES, {
              loadingLabel: 'Zeilen werden geladen',
            }),
          ],
        }),
      ],
    });
    const f = fixture();
    f.componentRef.setInput('loading', true);
    await f.whenStable();
    const root = f.nativeElement as HTMLElement;
    expect(root.querySelector('[aria-label="Zurücksetzen"]')).not.toBeNull();
    expect(root.textContent).toContain('Zeilen werden geladen');
    f.componentRef.setInput('config', {
      loadingLabel: 'Projekte werden geladen',
      labels: { reset: 'Meine Ansicht zurücksetzen' },
    });
    await f.whenStable();
    expect(root.querySelector('[aria-label="Meine Ansicht zurücksetzen"]')).not.toBeNull();
    expect(root.textContent).toContain('Projekte werden geladen');
  });
  it('treats a blank locale input as no locale and keeps the app pack', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHyalo({
          locale: 'de',
          messages: [localeMessages('de', HY_DATA_GRID_MESSAGES, { reset: 'Zurücksetzen' })],
        }),
      ],
    });
    const f = fixture();
    f.componentRef.setInput('locale', '');
    await f.whenStable();
    expect(
      (f.nativeElement as HTMLElement).querySelector('[aria-label="Zurücksetzen"]'),
    ).not.toBeNull();
  });
  it('expands selection via the native checkbox label without changing keyboard semantics', async () => {
    const f = fixture();
    f.componentRef.setInput('config', { selectionMode: 'multiple' });
    await f.whenStable();
    const root = f.nativeElement as HTMLElement;
    const controls = root.querySelectorAll<HTMLLabelElement>('.selection-control');
    expect(controls).toHaveLength(3);
    const row = controls[1]!;
    expect(row.control?.getAttribute('aria-label')).toBeTruthy();
    row.click();
    await f.whenStable();
    expect(f.componentInstance.selected()).toEqual([1]);
    controls[0]!.click();
    await f.whenStable();
    expect(f.componentInstance.selected()).toEqual([1, 2]);
  });
  it('sorts, selects, edits, and preserves caller-owned row objects', async () => {
    const f = fixture();
    f.componentRef.setInput('config', { selectionMode: 'multiple' });
    await f.whenStable();
    const original = f.componentInstance.data()[0]!;
    f.componentInstance.toggleSort('name');
    expect(f.componentInstance.filteredData().map((row) => row.id)).toEqual([2, 1]);
    f.componentInstance.toggleAll();
    expect(f.componentInstance.selected()).toEqual([2, 1]);
    f.componentInstance.beginEdit(original, 'name');
    f.componentInstance.updateEdit('name', 'Changed');
    expect(await f.componentInstance.commitEdit()).toBe(true);
    expect(f.componentInstance.data()[0]?.name).toBe('Changed');
    expect(original.name).toBe('B');
  });
  it('does not let an obsolete save clear or commit a newer save', async () => {
    const f = fixture();
    let resolveFirst: (value: boolean) => void = () => undefined,
      resolveSecond: (value: boolean) => void = () => undefined;
    const first = new Promise<boolean>((resolve) => (resolveFirst = resolve)),
      second = new Promise<boolean>((resolve) => (resolveSecond = resolve));
    let calls = 0;
    f.componentRef.setInput('canCommit', () => (++calls === 1 ? first : second));
    await f.whenStable();
    const grid = f.componentInstance,
      row = grid.data()[0]!;
    grid.beginEdit(row, 'name');
    grid.updateEdit('name', 'old');
    const old = grid.commitEdit();
    grid.cancelEdit();
    grid.beginEdit(row, 'name');
    grid.updateEdit('name', 'new');
    const current = grid.commitEdit();
    resolveFirst(true);
    expect(await old).toBe(false);
    expect(grid.saving()).toBe(true);
    resolveSecond(true);
    expect(await current).toBe(true);
    expect(grid.data()[0]?.name).toBe('new');
  });
  it('keeps thrown validators recoverable and source replacement transactional', async () => {
    const f = fixture();
    f.componentRef.setInput('columns', [
      {
        id: 'name',
        header: 'Name',
        cell: (row: Row) => row.name,
        write: (row: Row) => row,
        validate: () => {
          throw new Error('Offline');
        },
      },
    ]);
    await f.whenStable();
    f.componentInstance.beginEdit(f.componentInstance.data()[0]!, 'name');
    expect(await f.componentInstance.commitEdit()).toBe(false);
    expect(f.componentInstance.saving()).toBe(false);
  });
  it('localizes built-in grid controls and preserves configured labels', async () => {
    TestBed.inject(HyLocale).setLocale('fa-IR');
    const f = fixture();
    f.componentRef.setInput('config', {
      showFilters: true,
      selectionMode: 'multiple',
      searchLabel: 'جست‌وجوی پروژه‌ها',
      labels: {
        reset: 'پاک کردن فیلترها',
        filter: (column: string) => 'فیلتر پروژه بر پایهٔ ' + column,
      },
    });
    await f.whenStable();

    const element = f.nativeElement as HTMLElement;
    expect(element.querySelector('[aria-label="پاک کردن فیلترها"]')).not.toBeNull();
    expect(element.querySelector('[aria-label="فیلتر پروژه بر پایهٔ Name"]')).not.toBeNull();
    expect(element.querySelector('[aria-label="انتخاب ردیف‌های این صفحه"]')).not.toBeNull();
    expect(element.querySelector('[aria-label="صفحه‌های جدول"]')?.textContent).toContain(
      'صفحهٔ ۱ از ۱',
    );
    expect(element.textContent).toContain('جست‌وجوی پروژه‌ها');

    f.componentRef.setInput('locale', 'en');
    await f.whenStable();
    expect(element.querySelector('[aria-label="Grid pages"]')?.textContent).toContain(
      'Page 1 of 1',
    );
    expect(element.querySelector('[aria-label="پاک کردن فیلترها"]')).not.toBeNull();
  });
  it('saves, restores and resets a named view through getState and restoreState', async () => {
    const f = fixture();
    f.componentRef.setInput('config', { selectionMode: 'multiple' });
    await f.whenStable();
    const grid = f.componentInstance;
    const defaults = createHyGridView('Default', grid.getState());

    grid.toggleSort('name');
    grid.setSearch('A');
    grid.columnWidths.set({ name: 300 });
    grid.selected.set([1]);
    const stored = encodeHyGridView(createHyGridView('Sorted', grid.getState()));

    grid.restoreState(encodeHyGridState(defaults.state));
    expect(grid.sorts()).toEqual([]);
    expect(grid.search()).toBe('');
    expect(grid.columnWidths()).toEqual({});
    expect(grid.selected()).toEqual([]);

    grid.restoreState(encodeHyGridState(decodeHyGridView(stored, ['name'], [25]).state));
    expect(grid.sorts()).toEqual([{ column: 'name', direction: 'asc' }]);
    expect(grid.search()).toBe('A');
    expect(grid.columnWidths()).toEqual({ name: 300 });
    expect(grid.selected()).toEqual([]);
  });
  it('emits a lazy query instead of filtering remote data twice', async () => {
    const f = fixture();
    f.componentRef.setInput('lazy', true);
    f.componentRef.setInput('totalRecords', 200);
    await f.whenStable();
    f.componentInstance.setSearch('missing');
    expect(f.componentInstance.filteredData()).toHaveLength(2);
    expect(f.componentInstance.query().search).toBe('missing');
    expect(f.componentInstance.pageCount()).toBe(8);
  });
  it('labels lazy exports and limits selected records to the loaded page', async () => {
    const f = fixture();
    f.componentRef.setInput('lazy', true);
    f.componentRef.setInput('totalRecords', 200);
    f.componentRef.setInput('config', { selectionMode: 'multiple' });
    const grid = f.componentInstance;
    grid.selected.set([1, 3]);
    await f.whenStable();

    const element = f.nativeElement as HTMLElement;
    expect(element.querySelector('[aria-label="Export loaded page as CSV"]')).not.toBeNull();
    expect(element.textContent).toContain('Export loaded selection as CSV');
    expect(grid.exportCsv()).toBe('"Name"\r\n"B"\r\n"A"');
    expect(grid.exportCsv({ scope: 'loaded-selection' })).toBe('"Name"\r\n"B"');
    expect(grid.exportCsv({ scope: 'loaded-page' })).toBe(grid.exportCsv());

    grid.page.set(2);
    grid.data.set([{ id: 3, name: 'C' }]);
    expect(grid.exportCsv({ scope: 'loaded-selection' })).toBe('"Name"\r\n"C"');
    expect(grid.selected()).toEqual([1, 3]);

    grid.data.set([]);
    expect(grid.exportCsv({ scope: 'loaded-page' })).toBe('"Name"');
    expect(grid.exportCsv({ scope: 'loaded-selection' })).toBe('"Name"');
  });
  it('refuses partial filtered and selected scopes before emitting or downloading', async () => {
    const f = fixture();
    f.componentRef.setInput('lazy', true);
    f.componentRef.setInput('totalRecords', 200);
    const grid = f.componentInstance;
    grid.selected.set([1, 99, 150]);
    await f.whenStable();
    const events: number[] = [];
    grid.exported.subscribe((event) => events.push(event.count));

    expect(() => grid.exportCsv({ scope: 'filtered', download: true })).toThrow(
      /complete filtered result/,
    );
    expect(() => grid.exportCsv({ scope: 'selected', download: true })).toThrow(
      /selected rows are not loaded/,
    );
    expect(events).toEqual([]);
    expect(grid.exportCsv({ scope: 'loaded-selection' })).toBe('"Name"\r\n"B"');
    expect(grid.exportCsv({ scope: 'loaded-page' })).toBe('"Name"\r\n"B"\r\n"A"');
    expect(events).toEqual([1, 2]);
  });
  it('allows full scopes when their records are available and distinguishes empty from unknown', async () => {
    const f = fixture();
    f.componentRef.setInput('lazy', true);
    const grid = f.componentInstance;
    grid.selected.set([2, 2]);
    await f.whenStable();

    expect(() => grid.exportCsv({ scope: 'filtered' })).toThrow(RangeError);
    expect(grid.exportCsv({ scope: 'selected' })).toBe('"Name"\r\n"A"');
    f.componentRef.setInput('totalRecords', 2);
    expect(grid.exportCsv({ scope: 'filtered' })).toBe('"Name"\r\n"B"\r\n"A"');

    f.componentRef.setInput('loading', true);
    expect(() => grid.exportCsv({ scope: 'filtered' })).toThrow(RangeError);
    expect(() => grid.exportCsv({ scope: 'selected' })).toThrow(RangeError);
    expect(grid.exportCsv({ scope: 'loaded-selection' })).toBe('"Name"\r\n"A"');
    f.componentRef.setInput('loading', false);
    f.componentRef.setInput('error', 'Offline');
    expect(() => grid.exportCsv({ scope: 'filtered' })).toThrow(RangeError);
    expect(() => grid.exportCsv({ scope: 'selected' })).toThrow(RangeError);
    expect(grid.exportCsv({ scope: 'loaded-selection' })).toBe('"Name"\r\n"A"');

    f.componentRef.setInput('error', '');
    f.componentRef.setInput('totalRecords', 0);
    grid.data.set([]);
    grid.selected.set([]);
    expect(grid.exportCsv({ scope: 'filtered' })).toBe('"Name"');
    expect(grid.exportCsv({ scope: 'selected' })).toBe('"Name"');
  });
  it('gives the app the current server query even when the page is empty', async () => {
    const f = fixture();
    f.componentRef.setInput('lazy', true);
    f.componentRef.setInput('totalRecords', 0);
    f.componentRef.setInput('data', []);
    await f.whenStable();

    const grid = f.componentInstance;
    grid.setSearch('new projects');
    grid.sorts.set([{ column: 'name', direction: 'desc' }]);
    const failure = new Error('Offline');
    await expect(grid.requestServerExport(() => Promise.reject(failure))).rejects.toBe(failure);
    await expect(grid.requestServerExport((request) => request)).resolves.toEqual({
      scope: 'all-matching',
      query: {
        ...grid.query(),
        search: 'new projects',
        sorts: [{ column: 'name', direction: 'desc' }],
      },
      columns: ['name'],
    });
  });
  it('accepts a complete host-filtered result without overriding a reported total', async () => {
    const f = fixture();
    f.componentRef.setInput('lazy', true);
    await f.whenStable();
    const grid = f.componentInstance;
    expect(() => grid.exportCsv({ scope: 'filtered' })).toThrow(RangeError);
    expect(grid.exportCsv({ scope: 'filtered', completeResult: true })).toBe(
      '"Name"\r\n"B"\r\n"A"',
    );

    f.componentRef.setInput('loading', true);
    expect(() => grid.exportCsv({ scope: 'filtered', completeResult: true })).toThrow(RangeError);
    f.componentRef.setInput('loading', false);
    f.componentRef.setInput('error', 'Offline');
    expect(() => grid.exportCsv({ scope: 'filtered', completeResult: true })).toThrow(RangeError);
    f.componentRef.setInput('error', '');

    f.componentRef.setInput('totalRecords', 200);
    await f.whenStable();
    expect(() => grid.exportCsv({ scope: 'filtered', completeResult: true })).toThrow(RangeError);
  });

  it('preserves local filtered exports and protects spreadsheet formulas', async () => {
    const f = fixture();
    f.componentRef.setInput('data', [
      { id: 1, name: '=Formula' },
      { id: 2, name: 'Keep out' },
    ]);
    await f.whenStable();
    const grid = f.componentInstance;
    grid.setSearch('formula');
    expect(grid.exportCsv({ scope: 'filtered' })).toBe(`"Name"\r\n"'=Formula"`);
    expect(grid.exportCsv()).toBe(`"Name"\r\n"'=Formula"`);
    grid.selected.set([1, 2]);
    expect(grid.exportCsv({ scope: 'selected' })).toBe(`"Name"\r\n"'=Formula"`);
  });
});

it.each(['', 'bad_tag'])('renders with an invalid locale %s', async (locale) => {
  const view = fixture();
  view.componentRef.setInput('locale', locale);
  await view.whenStable();
  expect(view.nativeElement.textContent).toContain('Name');
});

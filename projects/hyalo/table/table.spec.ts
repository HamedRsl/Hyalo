import { TestBed } from '@angular/core/testing';
import { Component, TemplateRef, computed, signal, viewChild } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { HyTable, type HyTableColumn } from './table';
import { expectNoAxeViolations } from '../src/testing/axe';
interface Project {
  id: string;
  name: string;
  cost: number;
}
const data: readonly Project[] = Object.freeze([
  { id: 'a', name: 'Zebra', cost: 20 },
  { id: 'b', name: 'Alpha', cost: 5 },
]);
const columns: readonly HyTableColumn<Project>[] = [
  { id: 'name', header: 'Project', cell: (row) => row.name, sortable: true },
  { id: 'cost', header: 'Cost', cell: (row) => row.cost, sortable: true },
];
@Component({
  imports: [HyTable],
  template: `
    <ng-template #loading><b>Contacting accounts</b></ng-template>
    <ng-template #empty><em>Nothing billed yet</em></ng-template>
    <ng-template #costEditor let-row let-value="value" let-editing="editing">
      <span class="editor">{{ row.name }} · {{ value }} · {{ editing }}</span>
      <button type="button" (click)="table.commitEdit(24)">Save cost</button>
    </ng-template>
    <hy-table
      #table
      caption="Invoices"
      [data]="projects()"
      [rowKey]="key"
      [loading]="busy()"
      [columns]="columns()"
      [loadingTemplate]="loading"
      [emptyTemplate]="empty"
      selectable
    />
  `,
})
class TemplateTable {
  readonly projects = signal<readonly Project[]>([]);
  readonly busy = signal(true);
  readonly key = (row: Project) => row.id;
  readonly editor =
    viewChild<TemplateRef<import('./table').HyTableCellContext<Project>>>('costEditor');
  readonly columns = computed(() => [
    columns[0]!,
    { ...columns[1]!, footer: 'Cost in USD', editTemplate: this.editor() },
  ]);
}
async function setup() {
  const fixture = TestBed.createComponent(HyTable<Project>);
  fixture.componentRef.setInput('data', data);
  fixture.componentRef.setInput('columns', columns);
  fixture.componentRef.setInput('rowKey', (row: Project) => row.id);
  fixture.componentRef.setInput('rowLabel', (row: Project) => 'Select ' + row.name);
  fixture.componentRef.setInput('caption', 'Projects');
  fixture.componentRef.setInput('selectable', true);
  await fixture.whenStable();
  return fixture;
}
describe('HyTable', () => {
  it('only rebuilds virtual rows when the rendered range changes', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('virtual', true);
    fixture.componentRef.setInput('rowHeight', 48);
    fixture.componentRef.setInput('overscan', 0);
    fixture.componentRef.setInput(
      'data',
      Array.from({ length: 1000 }, (_, index) => ({
        id: String(index),
        name: 'row ' + index,
        cost: index,
      })),
    );
    await fixture.whenStable();
    const viewport = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      '.viewport',
    )!;
    Object.defineProperty(viewport, 'clientHeight', { configurable: true, value: 144 });
    const scroll = (offset: number) => {
      viewport.scrollTop = offset;
      viewport.dispatchEvent(new Event('scroll'));
    };
    scroll(0);
    const first = fixture.componentInstance.view();
    scroll(4);
    expect(fixture.componentInstance.view()).toBe(first);
    scroll(49);
    expect(fixture.componentInstance.view()).not.toBe(first);
    expect(fixture.componentInstance.view()[0]?.key).toBe('1');
  });

  it('matches Persian queries against Arabic letters in searches and default column filters', async () => {
    const fixture = await setup();
    const row = { id: 'c', name: 'علي كريمي', cost: 10 };
    fixture.componentRef.setInput('data', [...data, row]);
    const table = fixture.componentInstance;

    table.setSearch('علی');
    expect(table.filtered()).toEqual([row]);

    table.setSearch('');
    table.setFilter('name', 'کریمی');
    expect(table.filtered()).toEqual([row]);
  });
  it('renders distinct loading and empty templates and per-column footers with selection', async () => {
    const fixture = TestBed.createComponent(TemplateTable);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('tbody b')?.textContent).toBe('Contacting accounts');
    expect(element.querySelector<HTMLTableCellElement>('tbody td')?.colSpan).toBe(3);
    fixture.componentInstance.busy.set(false);
    await fixture.whenStable();
    expect(element.querySelector('tbody em')?.textContent).toBe('Nothing billed yet');
    fixture.componentInstance.projects.set(data);
    await fixture.whenStable();
    expect(element.querySelector('tbody em')).toBeNull();
    expect(
      [...element.querySelectorAll('tfoot td')].map((cell) => cell.textContent?.trim()),
    ).toEqual(['', '', 'Cost in USD']);
    element
      .querySelector('tbody tr[aria-rowindex] td:last-child')
      ?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await fixture.whenStable();
    expect(element.querySelector('.editor')?.textContent?.trim()).toBe('Zebra · 20 · true');
    const save = [...element.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Save cost',
    );
    expect(save).toBeDefined();
    save?.click();
    await fixture.whenStable();
    expect(element.querySelector('.editor')).toBeNull();
  });
  it('emits identifying payloads for the native table action channels', async () => {
    const fixture = await setup();
    const table = fixture.componentInstance;
    const events: import('./table').HyTableAction<Project>[] = [];
    table.action.subscribe((event) => events.push(event));
    const click = new MouseEvent('click');
    const menu = new MouseEvent('contextmenu');
    table.toggleSort(columns[0]!);
    table.toggleRow('a', click);
    table.toggleAll();
    table.context(menu, data[1]!);
    table.toggleExpanded(data[0]!);
    table.resizeColumn('cost', 100);
    table.moveColumn('cost', 0);
    table.moveRow('a', 1);
    expect(events).toEqual([
      { type: 'sort', column: 'name' },
      { type: 'selection', key: 'a', row: data[0], originalEvent: click },
      { type: 'select-all' },
      { type: 'context', key: 'b', row: data[1], originalEvent: menu },
      { type: 'expand', key: 'a', row: data[0] },
      { type: 'resize', column: 'cost' },
      { type: 'column-reorder', column: 'cost' },
      { type: 'row-reorder', key: 'a', row: data[0] },
    ]);
  });
  it('keeps the editor open after validation, and emits a committed value without writing caller data', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('columns', [
      columns[0]!,
      {
        ...columns[1]!,
        validateEdit: (value: unknown) =>
          (typeof value === 'number' && value >= 0) || 'Enter a positive cost',
      },
    ]);
    await fixture.whenStable();
    const table = fixture.componentInstance;
    const invalid = vi.fn(),
      committed = vi.fn();
    table.editInvalid.subscribe(invalid);
    table.editCommit.subscribe(committed);
    table.startEdit(data[0]!, 'cost');
    expect(table.commitEdit(-2)).toBe(false);
    expect(invalid).toHaveBeenCalledExactlyOnceWith({
      row: data[0],
      column: 'cost',
      value: -2,
      message: 'Enter a positive cost',
    });
    expect(table.editing()?.key).toBe('a');
    expect(table.commitEdit(22)).toBe(true);
    expect(committed).toHaveBeenCalledExactlyOnceWith({ row: data[0], column: 'cost', value: 22 });
    expect(table.editing()).toBeNull();
    expect(data[0]?.cost).toBe(20);
  });
  it('supports descending-first cycles and ignores duplicate directions', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('sortCycle', ['desc', 'desc', 'asc', null]);
    await fixture.whenStable();
    const table = fixture.componentInstance;
    const seen: unknown[] = [];
    table.action.subscribe((event) => seen.push(event));
    table.toggleSort(columns[0]!);
    expect(table.sortDirection('name')).toBe('desc');
    table.toggleSort(columns[0]!);
    expect(table.sortDirection('name')).toBe('asc');
    table.toggleSort(columns[0]!);
    expect(table.sortDirection('name')).toBeUndefined();
    expect(seen).toEqual(Array.from({ length: 3 }, () => ({ type: 'sort', column: 'name' })));
  });
  it('preserves multi-sort priority when changing an existing direction', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('sortMode', 'multiple');
    const rows = [
      { id: 'a', name: 'Alpha', cost: 1 },
      { id: 'b', name: 'Beta', cost: 2 },
      { id: 'c', name: 'Beta', cost: 1 },
    ];
    fixture.componentRef.setInput('data', rows);
    const table = fixture.componentInstance;
    table.toggleSort(columns[0]!);
    table.toggleSort(columns[1]!);
    table.toggleSort(columns[0]!);
    await fixture.whenStable();
    expect(table.query().sorts).toEqual([
      { column: 'name', direction: 'desc' },
      { column: 'cost', direction: 'asc' },
    ]);
    expect(table.pageRows().map((row) => row.id)).toEqual(['c', 'b', 'a']);
    expect(rows.map((row) => row.id)).toEqual(['a', 'b', 'c']);
  });
  it('emits server queries without re-filtering, sorting or paging the supplied page', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('mode', 'server');
    fixture.componentRef.setInput('page', 3);
    fixture.componentRef.setInput('pageSize', 2);
    fixture.componentRef.setInput('total', 100);
    fixture.componentRef.setInput('search', 'no local match');
    fixture.componentRef.setInput('filters', { cost: 999 });
    fixture.componentRef.setInput('sort', { column: 'cost', direction: 'asc' });
    const queries: unknown[] = [];
    const table = fixture.componentInstance;
    table.queryChange.subscribe((query) => queries.push(query));
    table.selected.set(['a']);
    await fixture.whenStable();
    expect(table.pageRows()).toEqual(data);
    expect(table.resultCount()).toBe(100);
    expect(
      fixture.nativeElement.querySelector('tbody tr[aria-rowindex]').getAttribute('aria-rowindex'),
    ).toBe('6');
    expect(queries.at(-1)).toMatchObject({
      page: 3,
      pageSize: 2,
      search: 'no local match',
      filters: { cost: 999 },
    });
    table.setSearch('new');
    await fixture.whenStable();
    expect(queries.at(-1)).toMatchObject({ page: 1, search: 'new' });
    fixture.componentRef.setInput('data', [{ id: 'new', name: 'Next page', cost: 9 }]);
    await fixture.whenStable();
    expect(table.selected()).toEqual(['a']);
  });

  it('combines global and custom column filters and resets the local page', async () => {
    const fixture = await setup();
    fixture.componentRef.setInput('columns', [
      columns[0]!,
      { ...columns[1]!, filter: (value: unknown, row: Project) => row.cost >= Number(value) },
    ]);
    fixture.componentRef.setInput('page', 3);
    fixture.componentRef.setInput('pageSize', 1);
    const table = fixture.componentInstance;
    table.setFilter('cost', 10);
    table.setSearch('ZEB');
    await fixture.whenStable();
    expect(table.page()).toBe(1);
    expect(table.pageRows().map((row) => row.id)).toEqual(['a']);
    table.setSearch('missing');
    await fixture.whenStable();
    expect(table.resultCount()).toBe(0);
    expect(fixture.nativeElement.textContent).toContain('No results');
  });

  it('cycles stable sorting without mutating caller rows', async () => {
    const fixture = await setup();
    const instance = fixture.componentInstance;
    instance.toggleSort(columns[0]!);
    await fixture.whenStable();
    expect(instance.view().map((row) => row.key)).toEqual(['b', 'a']);
    expect(fixture.nativeElement.querySelector('th[aria-sort]').getAttribute('aria-sort')).toBe(
      'ascending',
    );
    instance.toggleSort(columns[0]!);
    expect(instance.view().map((row) => row.key)).toEqual(['a', 'b']);
    instance.toggleSort(columns[0]!);
    expect(instance.sort()).toBeNull();
    expect(data.map((row) => row.id)).toEqual(['a', 'b']);
    await expectNoAxeViolations(fixture.nativeElement);
  });
  it('keeps off-page selection and exposes mixed selection', async () => {
    const fixture = await setup(),
      instance = fixture.componentInstance;
    instance.selected.set(['other', 'a']);
    await fixture.whenStable();
    const all = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    expect(all.indeterminate).toBe(true);
    instance.toggleAll();
    expect(instance.selected()).toEqual(['other', 'a', 'b']);
    fixture.componentRef.setInput('data', [data[1]]);
    await fixture.whenStable();
    instance.toggleAll();
    expect(instance.selected()).toEqual(['other', 'a']);
  });
  it('renders matching rows after filtering a scrolled virtual table', async () => {
    const fixture = await setup();
    const instance = fixture.componentInstance;
    fixture.componentRef.setInput('data', [
      ...data,
      ...Array.from({ length: 10000 }, (_, i) => ({ id: `extra-${i}`, name: 'Other', cost: i })),
    ]);
    fixture.componentRef.setInput('virtual', true);
    fixture.componentRef.setInput('overscan', 0);
    await fixture.whenStable();

    const viewport = fixture.nativeElement.querySelector('.viewport') as HTMLElement;
    Object.defineProperty(viewport, 'clientHeight', { value: 96 });
    viewport.scrollTop = 48 * 20;
    viewport.dispatchEvent(new Event('scroll'));
    await fixture.whenStable();
    expect(instance.view().map((row) => row.key)).toEqual(['extra-18', 'extra-19']);
    expect(viewport.querySelectorAll('tbody tr[aria-rowindex]')).toHaveLength(2);
    expect(viewport.querySelector('tbody tr[aria-rowindex]')?.getAttribute('aria-rowindex')).toBe(
      '22',
    );

    instance.setFilter('name', 'alpha');
    await fixture.whenStable();
    expect(instance.view().map((row) => row.key)).toEqual(['b']);
    expect(viewport.querySelector('tbody')?.textContent).toContain('Alpha');
    expect(viewport.textContent).not.toContain('No results');
  });
  it('supports native checkboxes and handles empty loading results', async () => {
    const fixture = await setup();
    const box = fixture.nativeElement.querySelectorAll('input')[1] as HTMLInputElement;
    box.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.selected()).toEqual(['a']);
    fixture.componentRef.setInput('data', []);
    fixture.componentRef.setInput('loading', true);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[aria-busy]').getAttribute('aria-busy')).toBe(
      'true',
    );
    expect(fixture.nativeElement.textContent).toContain('Loading');
    expect((fixture.nativeElement.querySelector('input') as HTMLInputElement).disabled).toBe(true);
  });
});

it('associates data cells with row-spanning group headers and their leaf column', async () => {
  const fixture = await setup();
  const element: HTMLElement = fixture.nativeElement;
  fixture.componentRef.setInput('selectable', true);
  fixture.componentRef.setInput('headerRowsIncludeControls', false);
  fixture.componentRef.setInput('headerRows', [
    [{ label: 'Project group', rowspan: 2 }, { label: 'Spending' }],
    [{ label: 'Cost center' }],
  ]);
  await fixture.whenStable();
  const row = element.querySelector('tbody tr')!;
  const cells = row.querySelectorAll('td');
  const labels = (cell: HTMLTableCellElement) =>
    cell.headers.split(' ').map((id) =>
      Array.from(element.querySelectorAll('th'))
        .find((header) => header.id === id)
        ?.textContent?.trim(),
    );
  expect(labels(cells[1]!)).toEqual(['Project group', expect.stringContaining('Project')]);
  expect(labels(cells[2]!)).toEqual(['Spending', 'Cost center', expect.stringContaining('Cost')]);
  expect(row.getAttribute('aria-rowindex')).toBe('4');
  expect(element.querySelector('table')?.getAttribute('aria-rowcount')).toBe('5');
});

import { TestBed } from '@angular/core/testing';
import { HY_TREE_TABLE_MESSAGES, HyTreeTable } from './tree-table';
import { localeMessages, provideHyalo } from '@hyalo/angular/core';
import { HY_DATA_GRID_STATUS_MESSAGES } from '@hyalo/angular/data-grid';
import type { HyTreeNode } from '@hyalo/angular/tree';
describe('HyTreeTable', () => {
  it('uses tree and embedded grid app messages from the same provider', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHyalo({
          locale: 'de',
          messages: [
            localeMessages('de', HY_TREE_TABLE_MESSAGES, { search: 'Ordner suchen' }),
            localeMessages('de', HY_DATA_GRID_STATUS_MESSAGES, {
              loadingLabel: 'Dateien werden geladen',
            }),
          ],
        }),
      ],
    });
    const f = TestBed.createComponent(HyTreeTable);
    f.componentRef.setInput('caption', 'Files');
    f.componentRef.setInput('nodes', []);
    f.componentRef.setInput('columns', [
      { id: 'name', header: 'Name', cell: (node: HyTreeNode) => node.label },
    ]);
    f.componentRef.setInput('loading', true);
    await f.whenStable();
    const root = f.nativeElement as HTMLElement;
    expect(root.querySelector('.toolbar label')?.textContent?.trim()).toBe('Ordner suchen');
    expect(root.querySelector('hy-data-grid [role="status"]')?.textContent).toBe(
      'Dateien werden geladen',
    );
  });
  it.each([
    ['ltr', 'ArrowRight', 'ArrowLeft'],
    ['rtl', 'ArrowLeft', 'ArrowRight'],
  ])(
    'follows inline direction when navigating the hierarchy in %s',
    async (direction, expand, collapse) => {
      const fixture = TestBed.createComponent(HyTreeTable);
      fixture.componentRef.setInput('caption', 'Files');
      fixture.componentRef.setInput('nodes', [
        { key: 'root', label: 'Workspace', children: [{ key: 'child', label: 'Notes' }] },
      ]);
      fixture.componentRef.setInput('columns', [
        { id: 'name', header: 'Name', cell: (node: HyTreeNode) => node.label },
      ]);
      const element = fixture.nativeElement as HTMLElement;
      element.style.direction = direction;
      await fixture.whenStable();

      const press = (cell: HTMLElement, key: string) =>
        cell.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      const root = element.querySelector<HTMLElement>('[data-column="name"]')!;
      press(root, expand);
      await fixture.whenStable();
      expect(fixture.componentInstance.expandedKeys()).toEqual(['root']);

      const child = element.querySelectorAll<HTMLElement>('[data-column="name"]')[1]!;
      root.closest('[data-row-key]')!.scrollIntoView = () => {};
      child.focus();
      press(child, collapse);
      await fixture.whenStable();
      expect(element.ownerDocument.activeElement).toBe(root);

      press(root, collapse);
      await fixture.whenStable();
      expect(fixture.componentInstance.expandedKeys()).toEqual([]);
    },
  );
  it('preserves ancestors, edits nested nodes, and restores its full wrapper query', async () => {
    const f = TestBed.createComponent(HyTreeTable);
    f.componentRef.setInput('caption', 'Files');
    f.componentRef.setInput('nodes', [
      { key: 'root', label: 'Workspace', children: [{ key: 'child', label: 'Notes', leaf: true }] },
    ]);
    f.componentRef.setInput('columns', [
      {
        id: 'name',
        header: 'Name',
        cell: (node: HyTreeNode) => node.label,
        write: (node: HyTreeNode, value: unknown) => ({ ...node, label: String(value) }),
      },
    ]);
    f.componentRef.setInput('expandedKeys', ['root']);
    await f.whenStable();
    const table = f.componentInstance;
    table.search.set('Notes');
    await f.whenStable();
    const grid = table.grid()!;
    expect(grid.data().map((node) => node.key)).toEqual(['root', 'child']);
    const saved = table.saveState();
    table.search.set('missing');
    table.expandedKeys.set([]);
    table.restoreState(saved);
    await f.whenStable();
    expect(table.search()).toBe('Notes');
    expect(table.expandedKeys()).toEqual(['root']);
    grid.beginEdit(grid.data()[1]!, 'name');
    grid.updateEdit('name', 'Updated');
    expect(await grid.commitEdit()).toBe(true);
    expect(table.nodes()[0]?.children?.[0]?.label).toBe('Updated');
  });
  it('exports the current filtered tree projection including ancestors', async () => {
    const f = TestBed.createComponent(HyTreeTable);
    f.componentRef.setInput('caption', 'Files');
    f.componentRef.setInput('nodes', [
      {
        key: 'root',
        label: 'Workspace',
        children: [
          { key: 'child', label: 'Notes' },
          { key: 'sibling', label: 'Draft' },
        ],
      },
    ]);
    f.componentRef.setInput('columns', [
      { id: 'name', header: 'Name', cell: (node: HyTreeNode) => node.label },
    ]);
    const table = f.componentInstance;
    table.search.set('Notes');
    await f.whenStable();

    expect(table.exportCsv({ scope: 'filtered' })).toBe('"Name"\r\n"Workspace"\r\n"Notes"');
    expect(table.exportCsv()).toBe(table.exportCsv({ scope: 'filtered' }));
  });
  it.each([
    ['collapsing the branch', (table: HyTreeTable<unknown>) => table.toggle('root', false)],
    ['searching for another child', (table: HyTreeTable<unknown>) => table.search.set('Draft')],
  ])(
    'exports visible selected rows after %s without clearing hidden selections',
    async (_title, hideChild) => {
      const f = TestBed.createComponent(HyTreeTable);
      f.componentRef.setInput('caption', 'Files');
      f.componentRef.setInput('nodes', [
        {
          key: 'root',
          label: 'Workspace',
          children: [
            { key: 'child', label: 'Notes' },
            { key: 'sibling', label: 'Draft' },
          ],
        },
      ]);
      f.componentRef.setInput('columns', [
        { id: 'name', header: 'Name', cell: (node: HyTreeNode) => node.label },
      ]);
      const table = f.componentInstance;
      table.expandedKeys.set(['root']);
      table.selected.set(['root', 'child']);
      await f.whenStable();
      expect(table.exportCsv({ scope: 'selected' })).toBe('"Name"\r\n"Workspace"\r\n"Notes"');

      hideChild(table);
      await f.whenStable();
      expect(table.selected()).toEqual(['root', 'child']);
      expect(table.exportCsv({ scope: 'selected' })).toBe('"Name"\r\n"Workspace"');

      table.selected.set(['child']);
      await f.whenStable();
      expect(table.exportCsv({ scope: 'selected' })).toBe('"Name"');
    },
  );
  it('localizes hierarchy actions and passes the locale to the underlying grid', async () => {
    const f = TestBed.createComponent(HyTreeTable);
    f.componentRef.setInput('caption', 'فایل‌ها');
    f.componentRef.setInput('locale', 'fa');
    f.componentRef.setInput('nodes', [{ key: 'root', label: 'پوشه', leaf: false }]);
    f.componentRef.setInput('columns', [
      { id: 'name', header: 'نام', cell: (node: HyTreeNode) => node.label },
    ]);
    f.componentRef.setInput('labels', { expandAll: 'گشودن همهٔ شاخه‌ها' });
    f.componentRef.setInput('error', 'خطا');
    await f.whenStable();

    const element = f.nativeElement as HTMLElement;
    const button = element.querySelector<HTMLButtonElement>('[aria-label="باز کردن پوشه"]')!;
    expect(button).not.toBeNull();
    expect(element.querySelector('[aria-label="تلاش دوباره"]')).not.toBeNull();
    expect(element.textContent).toContain('گشودن همهٔ شاخه‌ها');

    f.componentRef.setInput('loadingKeys', ['root']);
    await f.whenStable();
    expect(button.textContent).toBe('در حال بارگیری');
  });
});

it.each(['', 'bad_tag'])('renders with an invalid locale %s', async (locale) => {
  const view = TestBed.createComponent(HyTreeTable);
  view.componentRef.setInput('caption', 'Files');
  view.componentRef.setInput('nodes', [{ key: 'root', label: 'Workspace' }]);
  view.componentRef.setInput('columns', [
    { id: 'name', header: 'Name', cell: (node: HyTreeNode) => node.label },
  ]);
  view.componentRef.setInput('locale', locale);
  await view.whenStable();
  expect(view.nativeElement.textContent).toContain('Name');
});

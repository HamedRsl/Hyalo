import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { HyLocale } from '@hyalo/angular/core';
import { HyDataGrid, createHyGridView, encodeHyGridView } from '@hyalo/angular/data-grid';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DataGridPage from './data-grid';

const VIEWS_KEY = 'hyalo-docs-data-grid-views';
const PAGE = '/components/data-grid';

@Component({ template: 'Home' })
class HomePage {}

let harness: RouterTestingHarness | undefined;

// Opens the page through the router at `search`, the way a visitor opens a link.
async function openPage(search = '') {
  harness ??= await RouterTestingHarness.create();
  // Leaving first makes the router create a fresh page.
  await harness.navigateByUrl('/');
  await harness.navigateByUrl(PAGE + search);
  const fixture = harness.fixture;
  await fixture.whenStable();
  const page = harness.routeDebugElement!;
  const root = page.nativeElement as HTMLElement;
  const grid = page.queryAll(By.directive(HyDataGrid))[1]!.componentInstance as HyDataGrid<unknown>;
  const button = (text: string) =>
    [...root.querySelectorAll('button')].find((item) => item.textContent?.trim() === text)!;
  // The view selector comes before the grid in the saved views demo.
  const select = button('Save view').closest('.heavy-demo')!.querySelector('select')!;
  const choose = async (value: string) => {
    select.value = value;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
  };
  const shown = () => select.selectedOptions[0]?.textContent?.trim();
  const entries = () => [...select.options].map((option) => option.textContent?.trim());
  const settle = () => fixture.whenStable();
  return { fixture, page, root, grid, button, select, choose, shown, entries, settle };
}

function saveViews(...views: ReturnType<typeof createHyGridView>[]): void {
  localStorage.setItem(VIEWS_KEY, JSON.stringify(views.map(encodeHyGridView)));
}

// Builds the link the Copy share link button writes to the clipboard.
async function shareLink(change: (grid: HyDataGrid<unknown>) => void): Promise<string> {
  const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue();
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
  const page = await openPage();
  change(page.grid);
  await page.settle();
  page.button('Copy share link').click();
  await page.settle();
  vi.unstubAllGlobals();
  return new URL(writeText.mock.calls[0]![0]).search;
}

describe('data grid saved views demo', () => {
  beforeEach(() => {
    harness = undefined;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'components/data-grid', component: DataGridPage },
          { path: '**', component: HomePage },
        ]),
      ],
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.removeItem(VIEWS_KEY);
  });

  it('keeps a slow, outdated answer from replacing the newest query', async () => {
    vi.useFakeTimers();
    // The first request is the slowest possible answer, every later one the fastest.
    vi.spyOn(Math, 'random').mockReturnValueOnce(1).mockReturnValue(0);
    const fixture = TestBed.createComponent(DataGridPage);
    fixture.detectChanges();
    const grid = fixture.debugElement.queryAll(By.directive(HyDataGrid))[1]!
      .componentInstance as HyDataGrid<{ readonly name: string }>;

    grid.setSearch('Maple 4');
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(1000);
    fixture.detectChanges();

    expect(grid.data().length).toBeGreaterThan(0);
    expect(grid.data().every((row) => row.name.startsWith('Maple 4'))).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Outdated requests cancelled: 1');
  });

  it('returns to the default view after the query has changed', async () => {
    const fixture = TestBed.createComponent(DataGridPage);
    await fixture.whenStable();
    const grid = fixture.debugElement.queryAll(By.directive(HyDataGrid))[1]!
      .componentInstance as HyDataGrid<unknown>;
    grid.toggleSort('capacity');
    grid.setSearch('Maple');
    await fixture.whenStable();

    const button = [...(fixture.nativeElement as HTMLElement).querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === 'Default view',
    )!;
    button.click();
    expect(grid.sorts()).toEqual([]);
    expect(grid.search()).toBe('');
  });

  it('keeps Save off for a name made only of invisible characters', async () => {
    const fixture = TestBed.createComponent(DataGridPage);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const save = [...root.querySelectorAll('button')].find(
      (item) => item.textContent?.trim() === 'Save view',
    )!;
    const name = save.closest('.heavy-demo')!.querySelector('input')!;

    name.value = '\u200b\u200c';
    name.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(save.disabled).toBe(true);

    name.value = 'Mine\u200b';
    name.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    save.click();
    await fixture.whenStable();
    expect(root.querySelector('select option[value="saved:Mine"]')).not.toBeNull();
  });

  describe('shared links', () => {
    const sortByCapacity = (grid: HyDataGrid<unknown>) => grid.toggleSort('capacity');

    it('selects a Shared view entry, so choosing Default resets the grid', async () => {
      const page = await openPage(await shareLink(sortByCapacity));
      expect(page.grid.sorts()).toEqual([{ column: 'capacity', direction: 'asc' }]);
      expect(page.shown()).toBe('Shared view');

      await page.choose('default');
      expect(page.grid.sorts()).toEqual([]);
      expect(page.shown()).toBe('Default');

      // The link's view stays listed, so a stray arrow key on the closed select is not final.
      await page.choose('shared');
      expect(page.grid.sorts()).toEqual([{ column: 'capacity', direction: 'asc' }]);
      expect(page.shown()).toBe('Shared view');
    });

    it('keeps a view picked while the page is still removing ?view=', async () => {
      const page = await openPage(await shareLink(sortByCapacity));
      // Two quick arrow keys on the closed select: Default, then back to Shared view.
      page.select.value = 'default';
      page.select.dispatchEvent(new Event('change'));
      page.select.value = 'shared';
      page.select.dispatchEvent(new Event('change'));
      await page.settle();
      expect(page.grid.sorts()).toEqual([{ column: 'capacity', direction: 'asc' }]);
      expect(page.shown()).toBe('Shared view');
    });

    it('applies Default when a sidebar link drops ?view= while the page stays open', async () => {
      const page = await openPage(await shareLink(sortByCapacity));
      await TestBed.inject(Router).navigateByUrl(PAGE);
      await page.settle();
      expect(page.grid.sorts()).toEqual([]);
      expect(page.shown()).toBe('Default');
    });

    it('still resets to Default after the visitor changes the shared view', async () => {
      const page = await openPage(await shareLink(sortByCapacity));
      page.grid.setSearch('Maple');
      page.grid.toggleSort('name', true);
      await page.settle();

      await page.choose('default');
      expect(page.grid.sorts()).toEqual([]);
      expect(page.grid.search()).toBe('');
    });

    it('applies a saved view picked from a shared view', async () => {
      const page = await openPage();
      page.grid.toggleSort('team');
      await page.settle();
      saveViews(createHyGridView('By team', page.grid.getState()));

      const next = await openPage(await shareLink(sortByCapacity));
      expect(next.shown()).toBe('Shared view');
      await next.choose('saved:By team');
      expect(next.grid.sorts()).toEqual([{ column: 'team', direction: 'asc' }]);
      expect(next.shown()).toBe('By team');
      expect(next.entries()).toEqual(['Default', 'Shared view', 'By team']);
    });

    it('selects a view saved from the shared view', async () => {
      const page = await openPage(await shareLink(sortByCapacity));
      const name = page.select.closest('.heavy-demo')!.querySelector('input')!;
      name.value = 'From link';
      name.dispatchEvent(new Event('input'));
      await page.settle();
      page.button('Save view').click();
      await page.settle();
      expect(page.shown()).toBe('From link');
      expect(page.entries()).toEqual(['Default', 'Shared view', 'From link']);
    });

    describe('a link cut short', () => {
      // Every case cuts the same link, so only the first one opens a page to copy it.
      let value: string | undefined;

      // Each cut opens a new page. Separate tests give each page its own time limit.
      // A negative number counts from the end of the link.
      it.each([1, 2, 3, 5, 8, 13, 21, 34, 55, 'half', -3, -2, -1] as const)(
        'keeps the page and falls back to Default when cut at %s',
        async (cut) => {
          if (value === undefined) {
            const link = await shareLink(sortByCapacity);
            expect(link).toMatch(/^\?view=[\w-]+$/);
            value = link.slice('?view='.length);
          }
          const start = value.slice(0, cut === 'half' ? value.length >> 1 : cut);
          expect(start.length).toBeLessThan(value.length);

          const page = await openPage('?view=' + start);
          expect(page.grid.sorts()).toEqual([]);
          expect(page.shown()).toBe('Default');
          expect(page.entries()).toEqual(['Default']);
          expect(page.root.textContent).toContain('This shared link could not be opened');
          // The broken link leaves the address, so a reload does not repeat the message.
          expect(TestBed.inject(Router).url).toBe(PAGE);
        },
      );
    });

    it('falls back to Default for a link that holds something other than a view', async () => {
      const page = await openPage('?view=' + btoa('{"version":1,"name":"x"}'));
      expect(page.shown()).toBe('Default');
      expect(page.entries()).toEqual(['Default']);
    });

    it('selects Default or a saved view when the link holds the same view', async () => {
      const unchanged = await openPage(await shareLink(() => undefined));
      expect(unchanged.shown()).toBe('Default');
      expect(unchanged.entries()).toEqual(['Default']);

      const link = await shareLink(sortByCapacity);
      const source = await openPage(link);
      saveViews(createHyGridView('Capacity', source.grid.getState()));
      const page = await openPage(link);
      expect(page.shown()).toBe('Capacity');
      expect(page.entries()).toEqual(['Default', 'Capacity']);
      expect(page.button('Delete').disabled).toBe(false);
    });

    it('drops ?view= for a link that matches a saved view, which then behaves like one', async () => {
      const link = await shareLink(sortByCapacity);
      saveViews(createHyGridView('Cap', (await openPage(link)).grid.getState()));
      const page = await openPage(link);
      const router = TestBed.inject(Router);
      expect(page.shown()).toBe('Cap');
      expect(router.url).toBe(PAGE);

      // The page now stands on a saved view, so the bare page address changes nothing.
      page.grid.toggleSort('team');
      await page.settle();
      await router.navigateByUrl(PAGE);
      await page.settle();
      expect(page.grid.sorts()).toEqual([{ column: 'team', direction: 'asc' }]);
      expect(page.shown()).toBe('Edited view');
    });

    it('drops the link from the address after leaving the shared view, so a reload shows Default', async () => {
      const page = await openPage(await shareLink(sortByCapacity));
      await page.choose('default');
      const router = TestBed.inject(Router);
      expect(router.url).toBe(PAGE);

      const reloaded = await openPage(router.url.slice(PAGE.length));
      expect(reloaded.grid.sorts()).toEqual([]);
      expect(reloaded.shown()).toBe('Default');
    });

    it('opens a link copied in Persian and names its entries in Persian', async () => {
      TestBed.inject(HyLocale).setLocale('fa');
      const link = await shareLink(sortByCapacity);
      expect(link).toMatch(/^\?view=[\w-]+$/);
      const page = await openPage(link);
      expect(page.grid.sorts()).toEqual([{ column: 'capacity', direction: 'asc' }]);
      expect(page.entries()).toEqual(['پیش‌فرض', 'نمای اشتراکی']);
      expect(page.shown()).toBe('نمای اشتراکی');

      page.grid.toggleSort('team', true);
      await page.settle();
      expect(page.shown()).toBe('نمای ویرایش‌شده');

      const broken = await openPage(link.slice(0, -1));
      expect(broken.root.textContent).toContain('این پیوند اشتراکی باز نشد');
    });
  });

  describe('edited views', () => {
    it('applies a saved view again after the grid changed', async () => {
      const first = await openPage();
      first.grid.toggleSort('team');
      await first.settle();
      localStorage.setItem(
        VIEWS_KEY,
        JSON.stringify([encodeHyGridView(createHyGridView('A', first.grid.getState()))]),
      );
      const page = await openPage();
      await page.choose('saved:A');
      expect(page.shown()).toBe('A');

      page.grid.toggleSort('capacity');
      await page.settle();
      expect(page.shown()).toBe('Edited view');
      await page.choose('saved:A');
      expect(page.grid.sorts()).toEqual([{ column: 'team', direction: 'asc' }]);
      expect(page.shown()).toBe('A');
      expect(page.entries()).toEqual(['Default', 'A']);
    });

    it('returns to Default from the selector after the grid changed', async () => {
      const page = await openPage();
      page.grid.toggleSort('capacity');
      await page.settle();
      expect(page.shown()).toBe('Edited view');

      await page.choose('default');
      expect(page.grid.sorts()).toEqual([]);
      expect(page.entries()).toEqual(['Default']);
    });

    it('applies the shared view again after the grid changed', async () => {
      const page = await openPage(await shareLink((grid) => grid.toggleSort('capacity')));
      page.grid.toggleSort('name');
      await page.settle();
      expect(page.shown()).toBe('Edited view');
      expect(page.entries()).toEqual(['Default', 'Shared view', 'Edited view']);

      await page.choose('shared');
      expect(page.grid.sorts()).toEqual([{ column: 'capacity', direction: 'asc' }]);
      expect(page.shown()).toBe('Shared view');
      expect(page.entries()).toEqual(['Default', 'Shared view']);
    });

    it('keeps Default after a column moves away and back', async () => {
      const page = await openPage();
      page.grid.moveColumn('capacity', 'team');
      await page.settle();
      expect(page.shown()).toBe('Edited view');
      page.grid.moveColumn('team', 'capacity');
      await page.settle();
      expect(page.shown()).toBe('Default');
    });

    it('keeps a saved view with a hidden column after a column moves away and back', async () => {
      const first = await openPage();
      first.grid.setColumnVisible('team', false);
      await first.settle();
      saveViews(createHyGridView('NoTeam', first.grid.getState()));
      const page = await openPage();
      await page.choose('saved:NoTeam');
      page.grid.reorderColumn('capacity', 0);
      await page.settle();
      expect(page.shown()).toBe('Edited view');
      page.grid.reorderColumn('capacity', 1);
      await page.settle();
      expect(page.shown()).toBe('NoTeam');
    });

    it('keeps a saved view after one of its filters is changed and changed back', async () => {
      const first = await openPage();
      first.grid.setFilter({ column: 'team', operator: 'eq', value: 'Design' });
      first.grid.setFilter({ column: 'name', operator: 'contains', value: 'Maple' });
      await first.settle();
      saveViews(createHyGridView('Two', first.grid.getState()));
      const page = await openPage();
      await page.choose('saved:Two');
      page.grid.setFilter({ column: 'team', operator: 'eq', value: 'Support' });
      await page.settle();
      expect(page.shown()).toBe('Edited view');
      page.grid.setFilter({ column: 'team', operator: 'eq', value: 'Design' });
      await page.settle();
      expect(page.shown()).toBe('Two');
    });

    it('keeps Default after a column is resized and resized back', async () => {
      const page = await openPage();
      page.grid.resizeColumn('team', 178);
      await page.settle();
      expect(page.shown()).toBe('Edited view');
      page.grid.resizeColumn('team', 170);
      await page.settle();
      expect(page.shown()).toBe('Default');
    });
  });
});

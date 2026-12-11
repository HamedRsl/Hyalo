import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HyLocale } from '@hyalo/angular/core';
import { HyDataGrid, createHyGridView, encodeHyGridView } from '@hyalo/angular/data-grid';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DataGridPage from './data-grid';

const VIEWS_KEY = 'hyalo-docs-data-grid-views';

// Opens the page at `search`, the way a visitor opens a link.
async function openPage(search = '') {
  history.replaceState(null, '', location.pathname + search);
  const fixture = TestBed.createComponent(DataGridPage);
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const grid = fixture.debugElement.queryAll(By.directive(HyDataGrid))[1]!
    .componentInstance as HyDataGrid<unknown>;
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
  return { fixture, root, grid, button, select, choose, shown, entries };
}

// Builds the link the Copy share link button writes to the clipboard.
async function shareLink(change: (grid: HyDataGrid<unknown>) => void): Promise<string> {
  const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue();
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
  const page = await openPage();
  change(page.grid);
  await page.fixture.whenStable();
  page.button('Copy share link').click();
  await page.fixture.whenStable();
  page.fixture.destroy();
  vi.unstubAllGlobals();
  return new URL(writeText.mock.calls[0]![0]).search;
}

describe('data grid saved views demo', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.removeItem(VIEWS_KEY);
    history.replaceState(null, '', location.pathname);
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
    expect(root.querySelector('select option[value="Mine"]')).not.toBeNull();
  });

  describe('shared links', () => {
    const sortByCapacity = (grid: HyDataGrid<unknown>) => grid.toggleSort('capacity');

    it('selects a Shared view entry, so choosing Default resets the grid', async () => {
      const page = await openPage(await shareLink(sortByCapacity));
      expect(page.grid.sorts()).toEqual([{ column: 'capacity', direction: 'asc' }]);
      expect(page.shown()).toBe('Shared view');

      await page.choose('');
      expect(page.grid.sorts()).toEqual([]);
      expect(page.shown()).toBe('Default');
      expect(page.entries()).not.toContain('Shared view');
    });

    it('still resets to Default after the visitor changes the shared view', async () => {
      const page = await openPage(await shareLink(sortByCapacity));
      page.grid.setSearch('Maple');
      page.grid.toggleSort('name', true);
      await page.fixture.whenStable();
      expect(page.shown()).toBe('Shared view');

      await page.choose('');
      expect(page.grid.sorts()).toEqual([]);
      expect(page.grid.search()).toBe('');
    });

    it('applies a saved view picked from a shared view and drops the shared entry', async () => {
      const page = await openPage(await shareLink(sortByCapacity));
      page.grid.toggleSort('team');
      await page.fixture.whenStable();
      const saved = createHyGridView('By team', page.grid.getState());
      page.fixture.destroy();
      localStorage.setItem(VIEWS_KEY, JSON.stringify([encodeHyGridView(saved)]));

      const next = await openPage(await shareLink(sortByCapacity));
      expect(next.shown()).toBe('Shared view');
      await next.choose('By team');
      expect(next.grid.sorts()).toEqual([{ column: 'team', direction: 'asc' }]);
      expect(next.shown()).toBe('By team');
      expect(next.entries()).toEqual(['Default', 'By team']);
    });

    it('replaces the shared entry with a view saved from it', async () => {
      const page = await openPage(await shareLink(sortByCapacity));
      const name = page.select.closest('.heavy-demo')!.querySelector('input')!;
      name.value = 'From link';
      name.dispatchEvent(new Event('input'));
      await page.fixture.whenStable();
      page.button('Save view').click();
      await page.fixture.whenStable();
      expect(page.shown()).toBe('From link');
      expect(page.entries()).toEqual(['Default', 'From link']);
    });

    it.each([
      ['cut short', (search: string) => search.slice(0, -12)],
      ['not a view', () => '?view=' + encodeURIComponent('{"version":1,"name":"x"}')],
    ])('falls back to Default for a link that is %s', async (_, damage) => {
      const page = await openPage(damage(await shareLink(sortByCapacity)));
      expect(page.grid.sorts()).toEqual([]);
      expect(page.shown()).toBe('Default');
      expect(page.entries()).not.toContain('Shared view');
    });

    it('selects Default or a saved view when the link holds the same view', async () => {
      const unchanged = await openPage(await shareLink(() => undefined));
      expect(unchanged.shown()).toBe('Default');
      expect(unchanged.entries()).toEqual(['Default']);
      unchanged.fixture.destroy();

      const link = await shareLink(sortByCapacity);
      const source = await openPage(link);
      localStorage.setItem(
        VIEWS_KEY,
        JSON.stringify([encodeHyGridView(createHyGridView('Capacity', source.grid.getState()))]),
      );
      source.fixture.destroy();
      const page = await openPage(link);
      expect(page.shown()).toBe('Capacity');
      expect(page.entries()).toEqual(['Default', 'Capacity']);
      expect(page.button('Delete').disabled).toBe(false);
    });

    it('names the shared entry in Persian', async () => {
      TestBed.inject(HyLocale).setLocale('fa');
      const page = await openPage(await shareLink(sortByCapacity));
      expect(page.entries()).toEqual(['پیش‌فرض', 'نمای اشتراکی']);
      expect(page.shown()).toBe('نمای اشتراکی');
    });
  });
});

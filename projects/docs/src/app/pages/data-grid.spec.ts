import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HyDataGrid } from '@hyalo/angular/data-grid';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DataGridPage from './data-grid';

describe('data grid saved views demo', () => {
  afterEach(() => vi.useRealTimers());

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
});

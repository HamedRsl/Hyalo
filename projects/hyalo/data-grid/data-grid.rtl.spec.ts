import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HyDataGrid } from './data-grid';

interface Row {
  readonly id: number;
  readonly name: string;
}

@Component({
  imports: [HyDataGrid],
  template: `<div [attr.dir]="dir()">
    <hy-data-grid caption="Projects" [rowKey]="rowKey" [data]="data" [columns]="columns" />
  </div>`,
})
class DirectionHost {
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly rowKey = (row: Row): number => row.id;
  readonly data: Row[] = [{ id: 1, name: 'A' }];
  readonly columns = [{ id: 'name', header: 'Name', cell: (row: Row) => row.name, width: 160 }];
}

/** Presses `key` on the column resize handle inside a `dir` wrapper and returns the new width. */
async function widthAfterKey(dir: 'ltr' | 'rtl', key: string, shiftKey = false): Promise<number> {
  const f = TestBed.createComponent(DirectionHost);
  f.componentInstance.dir.set(dir);
  await f.whenStable();
  const grid = f.debugElement.query(By.directive(HyDataGrid)).componentInstance as HyDataGrid<Row>;
  const handle = f.nativeElement.querySelector('.column-resizer') as HTMLElement;
  handle.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, bubbles: true }));
  const width = grid.columnWidths()['name']!;
  f.destroy();
  return width;
}

describe('HyDataGrid column resize keys by reading direction', () => {
  it('widens a column with the end-of-line arrow and narrows it with the other', async () => {
    expect(await widthAfterKey('ltr', 'ArrowRight')).toBe(168);
    expect(await widthAfterKey('ltr', 'ArrowLeft')).toBe(152);
    expect(await widthAfterKey('rtl', 'ArrowLeft')).toBe(168);
    expect(await widthAfterKey('rtl', 'ArrowRight')).toBe(152);
    expect(await widthAfterKey('rtl', 'ArrowLeft', true)).toBe(192);
  });
});

import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HyDashboardLayout } from './dashboard-layout';

@Component({
  imports: [HyDashboardLayout],
  template: `<div [attr.dir]="dir()"><hy-dashboard-layout [tiles]="tiles" /></div>`,
})
class DirectionHost {
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly tiles = [{ id: 'a', label: 'A', x: 4, y: 0, width: 2, height: 2 }];
}

/** Presses `key` on the tile's move or resize button inside a `dir` wrapper and returns the tile. */
async function tileAfterKey(dir: 'ltr' | 'rtl', button: 'move' | 'resize', key: string) {
  const f = TestBed.createComponent(DirectionHost);
  f.componentInstance.dir.set(dir);
  await f.whenStable();
  const layout = f.debugElement.query(By.directive(HyDashboardLayout))
    .componentInstance as HyDashboardLayout<unknown>;
  const control = f.nativeElement.querySelector('button.' + button) as HTMLButtonElement;
  control.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  const { x, width } = layout.tiles()[0]!;
  f.destroy();
  return { x, width };
}

describe('HyDashboardLayout arrow keys by reading direction', () => {
  it('moves a tile toward the end of the line with the end-of-line arrow', async () => {
    expect(await tileAfterKey('ltr', 'move', 'ArrowRight')).toEqual({ x: 5, width: 2 });
    expect(await tileAfterKey('ltr', 'move', 'ArrowLeft')).toEqual({ x: 3, width: 2 });
    expect(await tileAfterKey('rtl', 'move', 'ArrowRight')).toEqual({ x: 3, width: 2 });
    expect(await tileAfterKey('rtl', 'move', 'ArrowLeft')).toEqual({ x: 5, width: 2 });
  });

  it('widens a tile with the end-of-line arrow', async () => {
    expect(await tileAfterKey('ltr', 'resize', 'ArrowRight')).toEqual({ x: 4, width: 3 });
    expect(await tileAfterKey('ltr', 'resize', 'ArrowLeft')).toEqual({ x: 4, width: 1 });
    expect(await tileAfterKey('rtl', 'resize', 'ArrowLeft')).toEqual({ x: 4, width: 3 });
    expect(await tileAfterKey('rtl', 'resize', 'ArrowRight')).toEqual({ x: 4, width: 1 });
  });
});

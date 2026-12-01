import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HySplitter } from './splitter';

@Component({
  imports: [HySplitter],
  template: `<div [attr.dir]="dir()">
    <hy-splitter [panes]="panes" [orientation]="orientation()" />
  </div>`,
})
class DirectionHost {
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly orientation = signal<'horizontal' | 'vertical'>('horizontal');
  readonly panes = [
    { id: 'a', label: 'A', size: 50 },
    { id: 'b', label: 'B', size: 50 },
  ];
}

/** Presses `key` on the gutter inside a `dir` wrapper and returns the pane sizes afterwards. */
/** Whether the last key pressed by sizesAfterKey was handled (default prevented). */
let lastKeyPrevented = false;
async function sizesAfterKey(
  dir: 'ltr' | 'rtl',
  orientation: 'horizontal' | 'vertical',
  key: string,
): Promise<readonly number[]> {
  const f = TestBed.createComponent(DirectionHost);
  f.componentInstance.dir.set(dir);
  f.componentInstance.orientation.set(orientation);
  await f.whenStable();
  const splitter = f.debugElement.query(By.directive(HySplitter))
    .componentInstance as HySplitter<unknown>;
  const gutter = f.nativeElement.querySelector('[role=separator]') as HTMLElement;
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  gutter.dispatchEvent(event);
  lastKeyPrevented = event.defaultPrevented;
  const sizes = splitter.effectiveSizes();
  f.destroy();
  return sizes;
}

describe('HySplitter arrow keys by reading direction', () => {
  it('moves a horizontal gutter toward the arrow, so the first pane grows on the end-of-line arrow', async () => {
    expect(await sizesAfterKey('ltr', 'horizontal', 'ArrowRight')).toEqual([52, 48]);
    expect(await sizesAfterKey('ltr', 'horizontal', 'ArrowLeft')).toEqual([48, 52]);
    expect(await sizesAfterKey('rtl', 'horizontal', 'ArrowRight')).toEqual([48, 52]);
    expect(await sizesAfterKey('rtl', 'horizontal', 'ArrowLeft')).toEqual([52, 48]);
  });

  it('ignores left and right on a vertical gutter in either direction', async () => {
    for (const dir of ['ltr', 'rtl'] as const) {
      expect(await sizesAfterKey(dir, 'vertical', 'ArrowRight')).toEqual([50, 50]);
      expect(lastKeyPrevented).toBe(false);
      expect(await sizesAfterKey(dir, 'vertical', 'ArrowLeft')).toEqual([50, 50]);
      expect(lastKeyPrevented).toBe(false);
      expect(await sizesAfterKey(dir, 'vertical', 'ArrowDown')).toEqual([52, 48]);
      expect(lastKeyPrevented).toBe(true);
      await sizesAfterKey(dir, 'horizontal', 'ArrowLeft');
      expect(lastKeyPrevented).toBe(true);
    }
  });
});

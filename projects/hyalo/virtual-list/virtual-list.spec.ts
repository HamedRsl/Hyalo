import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HY_VIRTUAL_LIST, HyVirtualList, type HyVirtualRange } from './virtual-list';
import { expectNoAxeViolations } from '../src/testing/axe';

@Component({
  imports: [HY_VIRTUAL_LIST],
  template: `<hy-virtual-list
    #list
    label="Events"
    [items]="items()"
    [itemKey]="key"
    [rowHeight]="20"
    [overscan]="2"
    [orientation]="orientation()"
    [columnCount]="columns()"
    [columnWidth]="100"
    [virtual]="virtual()"
    [appendOnly]="appendOnly()"
    [loadRange]="loader()"
    (rangeChange)="ranges.push($event)"
  >
    <ng-template [hyVirtualItem]="list" let-item let-index="index"
      >{{ index + 1 }}: {{ item.name }}</ng-template
    >
  </hy-virtual-list>`,
})
class Host {
  readonly items = signal(Array.from({ length: 1000 }, (_, id) => ({ id, name: 'Event ' + id })));
  readonly key = (item: { id: number }): number => item.id;
  readonly orientation = signal<'vertical' | 'horizontal' | 'grid'>('vertical');
  readonly columns = signal(25);
  readonly virtual = signal(true);
  readonly appendOnly = signal(false);
  readonly ranges: HyVirtualRange[] = [];
  readonly loader = signal<
    ((range: HyVirtualRange, signal: AbortSignal) => Promise<void>) | undefined
  >(undefined);
}
@Component({
  imports: [HY_VIRTUAL_LIST],
  template: `<div [attr.dir]="dir()">
    <hy-virtual-list
      #list
      label="Tiles"
      [items]="items"
      [itemKey]="key"
      [rowHeight]="20"
      [orientation]="orientation()"
      [columnCount]="5"
      [virtual]="false"
    >
      <ng-template [hyVirtualItem]="list" let-item>{{ item }}</ng-template>
    </hy-virtual-list>
  </div>`,
})
class DirectionHost {
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly orientation = signal<'vertical' | 'horizontal' | 'grid'>('grid');
  readonly items = Array.from({ length: 20 }, (_, id) => id);
  readonly key = (item: number): number => item;
}

/** Focuses item `from` inside a `dir` wrapper, presses `key`, and returns the focused item index. */
/** Whether the last key pressed by itemAfterArrow was handled (default prevented). */
let lastKeyPrevented = false;
async function itemAfterArrow(
  dir: 'ltr' | 'rtl',
  orientation: 'vertical' | 'horizontal' | 'grid',
  from: number,
  key: string,
): Promise<number> {
  const f = TestBed.createComponent(DirectionHost);
  f.componentInstance.dir.set(dir);
  f.componentInstance.orientation.set(orientation);
  await f.whenStable();
  const list = f.nativeElement.querySelector('hy-virtual-list') as HTMLElement;
  (list.querySelector(`[data-hy-virtual-index="${from}"]`) as HTMLElement).focus();
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  list.dispatchEvent(event);
  lastKeyPrevented = event.defaultPrevented;
  await f.whenStable();
  const index = Number((document.activeElement as HTMLElement).dataset['hyVirtualIndex']);
  f.destroy();
  return index;
}

@Component({
  imports: [HY_VIRTUAL_LIST],
  template: `<hy-virtual-list
      #list
      label="Editable items"
      [items]="items()"
      [itemKey]="key"
      [rowHeight]="32"
      ><ng-template [hyVirtualItem]="list" let-item
        ><input aria-label="Edit item" [value]="item.name" /></ng-template></hy-virtual-list
    ><button type="button">Outside</button>`,
})
class EditableHost {
  readonly items = signal([
    { id: 1, name: 'First' },
    { id: 2, name: 'Second' },
  ]);
  readonly key = (item: { id: number }): number => item.id;
}

describe('HyVirtualList', () => {
  it('preserves actual nested input focus through immutable item refreshes', async () => {
    const fixture = TestBed.createComponent(EditableHost);
    await fixture.whenStable();
    const field = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    field.focus();
    field.setSelectionRange(1, 3);
    expect(document.activeElement).toBe(field);
    fixture.componentInstance.items.update((items) => items.map((item) => ({ ...item })));
    await fixture.whenStable();
    expect(document.activeElement).toBe(field);
    expect(field.selectionStart).toBe(1);
    expect(field.selectionEnd).toBe(3);
    fixture.destroy();
  });

  it('cancels a pending keyboard focus jump when the user has left the list', async () => {
    const fixture = TestBed.createComponent(EditableHost);
    await fixture.whenStable();
    const list = fixture.nativeElement.querySelector('hy-virtual-list') as HTMLElement;
    const outside = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    list.focus();
    list.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }),
    );
    outside.focus();
    await fixture.whenStable();
    expect(document.activeElement).toBe(outside);
    fixture.destroy();
  });
  it('renders a bounded slice with item positions and disconnects observers', async () => {
    let resize: ResizeObserverCallback | undefined;
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          resize = callback;
        }
        observe(): void {}
        disconnect = disconnect;
      },
    );
    try {
      const f = TestBed.createComponent(Host);
      await f.whenStable();
      const list = f.nativeElement.querySelector('hy-virtual-list') as HTMLElement;
      expect(list.querySelectorAll('[role=listitem]')).toHaveLength(12);
      resize?.([{ contentRect: { height: 100 } }] as ResizeObserverEntry[], {} as ResizeObserver);
      await f.whenStable();
      list.scrollTop = 400;
      list.dispatchEvent(new Event('scroll'));
      await f.whenStable();
      const first = list.querySelector('[role=listitem]') as HTMLElement;
      expect(first.getAttribute('aria-posinset')).toBe('19');
      expect(first.getAttribute('aria-setsize')).toBe('1000');
      expect(list.querySelectorAll('[role=listitem]')).toHaveLength(10);
      first.focus();
      list.scrollTop = 1000;
      list.dispatchEvent(new Event('scroll'));
      await f.whenStable();
      expect(document.activeElement).toBe(list);
      await expectNoAxeViolations(f.nativeElement);
      f.destroy();
      expect(disconnect).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('navigates to unrendered items and retains a focus destination when filtering removes one', async () => {
    const f = TestBed.createComponent(Host);
    await f.whenStable();
    const list = f.nativeElement.querySelector('hy-virtual-list') as HTMLElement;
    list.focus();
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    await f.whenStable();
    expect((document.activeElement as HTMLElement).getAttribute('aria-posinset')).toBe('1000');
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    list.dispatchEvent(new Event('scroll'));
    await f.whenStable();
    expect((document.activeElement as HTMLElement).getAttribute('aria-posinset')).toBe('1');
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    await f.whenStable();
    f.componentInstance.items.set(f.componentInstance.items().slice(0, 3));
    await f.whenStable();
    expect(document.activeElement).toBe(list);
    list.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    await f.whenStable();
    expect((document.activeElement as HTMLElement).getAttribute('aria-posinset')).toBe('1');
    await expectNoAxeViolations(f.nativeElement);
  });

  it('deduplicates rendered ranges and cancels stale loads across scroll, resize and retries', async () => {
    const fixture = TestBed.createComponent(Host);
    const host = fixture.componentInstance;
    const request = vi.fn<(range: HyVirtualRange, signal: AbortSignal) => Promise<void>>();
    const completions: { finish(): void; fail(reason: unknown): void }[] = [];
    request.mockImplementation(
      () =>
        new Promise<void>((resolve, reject) => {
          completions.push({ finish: resolve, fail: reject });
        }),
    );
    host.loader.set(request);
    await fixture.whenStable();
    const target = fixture.debugElement.query(By.directive(HyVirtualList));
    const list = target.componentInstance as HyVirtualList<unknown>;
    const node = target.nativeElement as HTMLElement;
    expect(request).toHaveBeenCalledOnce();
    expect(host.ranges).toEqual([{ start: 0, end: 12 }]);
    list.scrollTo({ top: 1 });
    await fixture.whenStable();
    expect(request).toHaveBeenCalledOnce();
    list.scrollTo({ top: 400 });
    await fixture.whenStable();
    expect(host.ranges.at(-1)).toEqual({ start: 18, end: 32 });
    expect(request.mock.calls[0]![1].aborted).toBe(true);
    completions[0]?.finish();
    await fixture.whenStable();
    expect(list.loading()).toBe(true);
    completions[1]?.fail(new Error('offline'));
    await vi.waitFor(() => expect(list.error()).toEqual(new Error('offline')));
    list.retry();
    await fixture.whenStable();
    completions[2]?.finish();
    await vi.waitFor(() => expect(list.loading()).toBe(false));
    expect(list.error()).toBeNull();
    Object.defineProperty(node, 'clientHeight', { value: 40 });
    window.dispatchEvent(new Event('resize'));
    await fixture.whenStable();
    expect(host.ranges.at(-1)).toEqual({ start: 18, end: 25 });
    host.items.set(host.items().slice(0, 3));
    await fixture.whenStable();
    expect(host.ranges.at(-1)).toEqual({ start: 0, end: 3 });
    const last = request.mock.calls.at(-1);
    fixture.destroy();
    expect(last?.[1].aborted).toBe(true);
  });

  it('bounds both grid axes and resets retained rows after bypass or replacement', async () => {
    const fixture = TestBed.createComponent(Host);
    const host = fixture.componentInstance;
    host.orientation.set('grid');
    host.appendOnly.set(true);
    await fixture.whenStable();
    const target = fixture.debugElement.query(By.directive(HyVirtualList));
    const list = target.componentInstance as HyVirtualList<unknown>;
    const node = target.nativeElement as HTMLElement;
    Object.defineProperties(node, { clientWidth: { value: 200 }, clientHeight: { value: 40 } });
    window.dispatchEvent(new Event('resize'));
    await fixture.whenStable();
    expect(node.querySelectorAll('[role=listitem]')).toHaveLength(60);
    list.scrollToIndex(255, { align: 'center' });
    await fixture.whenStable();
    expect(node.scrollTop).toBe(190);
    expect(node.scrollLeft).toBe(450);
    expect(node.querySelector('[data-hy-virtual-index="255"]')).not.toBeNull();
    expect(list.renderedRange().start).toBe(0);
    host.virtual.set(false);
    await fixture.whenStable();
    expect(node.querySelectorAll('[role=listitem]')).toHaveLength(1000);
    host.virtual.set(true);
    await fixture.whenStable();
    expect(list.renderedRange().start).toBe(175);
    host.items.set(host.items().slice(0, 12));
    await fixture.whenStable();
    expect(list.renderedRange()).toEqual({ start: 0, end: 12 });
  });
  it.each(['grid', 'horizontal'] as const)(
    'moves %s focus along the reading direction with left and right arrows',
    async (orientation) => {
      expect(await itemAfterArrow('ltr', orientation, 6, 'ArrowRight')).toBe(7);
      expect(await itemAfterArrow('ltr', orientation, 6, 'ArrowLeft')).toBe(5);
      expect(await itemAfterArrow('rtl', orientation, 6, 'ArrowRight')).toBe(5);
      expect(await itemAfterArrow('rtl', orientation, 6, 'ArrowLeft')).toBe(7);
    },
  );
  it('ignores left and right arrows in a vertical list in either direction', async () => {
    expect(await itemAfterArrow('ltr', 'vertical', 6, 'ArrowRight')).toBe(6);
    expect(lastKeyPrevented).toBe(false);
    expect(await itemAfterArrow('rtl', 'vertical', 6, 'ArrowLeft')).toBe(6);
    expect(lastKeyPrevented).toBe(false);
    expect(await itemAfterArrow('rtl', 'grid', 6, 'ArrowLeft')).toBe(7);
    expect(lastKeyPrevented).toBe(true);
  });
});

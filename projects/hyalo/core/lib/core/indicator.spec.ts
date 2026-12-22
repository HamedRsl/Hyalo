import { Directionality } from '@angular/cdk/bidi';
import { Component, ElementRef, signal, viewChild, viewChildren } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { trackIndicator } from './indicator';

@Component({
  template: `
    <div #row>
      @for (item of items; track item) {
        <span #item>{{ item }}</span>
      }
    </div>
  `,
})
class Host {
  readonly items = ['a', 'b', 'c'];
  readonly selected = signal(1);
  private readonly row = viewChild<ElementRef<HTMLElement>>('row');
  private readonly spans = viewChildren('item', { read: ElementRef<HTMLElement> });
  readonly ready = trackIndicator(
    this.row,
    () => this.spans()[this.selected()]?.nativeElement ?? null,
  );
}

/**
 * jsdom has no layout, so each item reports a 50px box at 50px * index,
 * counted from the right edge when the page is right to left.
 */
function stubLayout(): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const siblings = this.parentElement?.children.length ?? 1;
    const order = this.tagName === 'SPAN' ? [...this.parentElement!.children].indexOf(this) : 0;
    const rtl = document.documentElement.dir === 'rtl';
    const index = rtl && this.tagName === 'SPAN' ? siblings - 1 - order : order;
    const left = this.tagName === 'SPAN' ? 10 + index * 50 : 10;
    return { left, width: this.tagName === 'SPAN' ? 50 : 150 } as DOMRect;
  });
}

describe('trackIndicator', () => {
  beforeEach(() => {
    stubLayout();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(0)));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.documentElement.removeAttribute('dir');
  });

  it('places the indicator under the selected item and turns ready', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const row: HTMLElement = fixture.nativeElement.querySelector('div');
    expect(row.style.getPropertyValue('--hy-ind-x')).toBe('50px');
    expect(row.style.getPropertyValue('--hy-ind-size')).toBe('50px');
    expect(fixture.componentInstance.ready()).toBe(false);
    await new Promise((resolve) => setTimeout(resolve));
    expect(fixture.componentInstance.ready()).toBe(true);
  });

  it('follows the selection', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    fixture.componentInstance.selected.set(2);
    await fixture.whenStable();
    const row: HTMLElement = fixture.nativeElement.querySelector('div');
    expect(row.style.getPropertyValue('--hy-ind-x')).toBe('100px');
  });

  it('measures in layout pixels under a zoomed or scaled ancestor', async () => {
    // The row is laid out 300px wide but shows at 150px, as with zoom: 0.5.
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.tagName === 'DIV' ? 300 : 0;
    });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const row: HTMLElement = fixture.nativeElement.querySelector('div');
    expect(row.style.getPropertyValue('--hy-ind-x')).toBe('100px');
    expect(row.style.getPropertyValue('--hy-ind-size')).toBe('100px');
  });

  it('stays unplaced while nothing is selected', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.selected.set(-1);
    await fixture.whenStable();
    const row: HTMLElement = fixture.nativeElement.querySelector('div');
    expect(row.style.getPropertyValue('--hy-ind-x')).toBe('');
    expect(fixture.componentInstance.ready()).toBe(false);
  });

  it('moves with the item when the direction changes', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.selected.set(0);
    await fixture.whenStable();
    const row: HTMLElement = fixture.nativeElement.querySelector('div');
    expect(row.style.getPropertyValue('--hy-ind-x')).toBe('0px');

    // The row keeps its width, so only the direction can trigger a new measure.
    document.documentElement.dir = 'rtl';
    TestBed.inject(Directionality).valueSignal.set('rtl');
    await fixture.whenStable();
    expect(row.style.getPropertyValue('--hy-ind-x')).toBe('100px');

    document.documentElement.dir = 'ltr';
    TestBed.inject(Directionality).valueSignal.set('ltr');
    await fixture.whenStable();
    expect(row.style.getPropertyValue('--hy-ind-x')).toBe('0px');
  });
});

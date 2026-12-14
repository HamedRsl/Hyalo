import { Component, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Dialog } from '@angular/cdk/dialog';
import { HY_DIALOG_DATA } from '@hyalo/angular/dialog';
import { HyMotion } from '@hyalo/angular/motion';
import { HyBottomSheet, HyBottomSheetHost } from './bottom-sheet';
import { pointer } from '../src/testing/pointer';
import { expectNoAxeViolations } from '../src/testing/axe';
@Component({ template: '<p>{{ data }}</p><button type="button">Content action</button>' })
class Body {
  readonly data = inject(HY_DIALOG_DATA);
}
@Component({
  imports: [HyBottomSheetHost],
  template:
    '<button type="button">Open</button><hy-bottom-sheet #sheet label="Details" [(open)]="open" (breakpointChange)="point.set($event)"><p>Projected content</p></hy-bottom-sheet>',
})
class Host {
  readonly open = signal(false);
  readonly point = signal(0);
}
describe('HyBottomSheet', () => {
  beforeEach(() => TestBed.inject(HyMotion).setReduced(true));
  afterEach(() => {
    TestBed.inject(Dialog).closeAll();
    TestBed.inject(HyMotion).setReduced(null);
  });
  it('passes data, exposes snap state, rejects invalid stops, and resolves its result', async () => {
    const ref = TestBed.inject(HyBottomSheet).open<string>(Body, {
      label: 'Details',
      data: 'Delivery address',
      breakpoints: [0.3, 0.7],
      initialBreakpoint: 0.3,
    });
    TestBed.tick();
    await new Promise((r) => setTimeout(r));
    const panel = document.querySelector<HTMLElement>('.cdk-dialog-container')!;
    expect(panel.textContent).toContain('Delivery address');
    expect(ref.breakpoint()).toBe(0.3);
    ref.snapTo(1);
    expect(ref.breakpoint()).toBe(1);
    expect(() => ref.snapTo(0.9)).toThrow(RangeError);
    await expectNoAxeViolations(panel);
    ref.close('done');
    expect(await ref.closed).toBe('done');
  });
  it('keeps a non-dismissible sheet open at zero and supports keyboard resizing', async () => {
    const ref = TestBed.inject(HyBottomSheet).open(Body, {
      label: 'Details',
      breakpoints: [0, 0.5, 1],
      initialBreakpoint: 0.5,
      dismissible: false,
    });
    TestBed.tick();
    await new Promise((r) => setTimeout(r));
    ref.snapTo(0);
    expect(ref.breakpoint()).toBe(0.5);
    document
      .querySelector('[data-hy-sheet-handle]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(ref.breakpoint()).toBe(1);
    ref.close();
    await ref.closed;
  });
  it.each([undefined, true])(
    'hands touch from partial resize to native scrolling only when opted in (%s)',
    async (scrollHandoff) => {
      const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(400);
      try {
        const ref = TestBed.inject(HyBottomSheet).open(Body, { label: 'Details', scrollHandoff });
        TestBed.tick();
        await ref.opened;
        const panel = document.querySelector<HTMLElement>('.cdk-dialog-container')!;
        const body = panel.querySelector<HTMLElement>('.body')!;
        expect(body.classList.contains('body-drag')).toBe(scrollHandoff === true);
        pointer(body, 'pointerdown', 30, 200);
        pointer(body, 'pointermove', 30, 30);
        expect(panel.hasAttribute('data-dragging')).toBe(scrollHandoff === true);
        pointer(body, 'pointercancel', 30, 30);
        expect(panel.hasAttribute('data-dragging')).toBe(false);
        expect(ref.breakpoint()).toBe(0.5);
        pointer(body, 'pointerdown', 30, 200);
        pointer(body, 'pointermove', 30, 30);
        pointer(body, 'pointerup', 30, 30);
        expect(ref.breakpoint()).toBe(scrollHandoff ? 1 : 0.5);
        TestBed.tick();
        expect(body.classList.contains('body-drag')).toBe(false);
        pointer(body, 'pointerdown', 30, 30);
        pointer(body, 'pointermove', 30, 200);
        expect(panel.hasAttribute('data-dragging')).toBe(false);
        pointer(body, 'pointercancel', 30, 200);
        ref.close();
        await ref.closed;
      } finally {
        height.mockRestore();
      }
    },
  );

  it('keeps a partial peek modal and returns focus on Escape', async () => {
    const trigger = document.createElement('button');
    document.body.append(trigger);
    trigger.focus();
    try {
      const ref = TestBed.inject(HyBottomSheet).open(Body, {
        label: 'Details',
        initialBreakpoint: 0.5,
      });
      TestBed.tick();
      await ref.opened;
      await new Promise((resolve) => setTimeout(resolve));
      const panel = document.querySelector<HTMLElement>('.cdk-dialog-container')!;
      expect(panel.getAttribute('aria-modal')).toBe('true');
      expect(panel.getAttribute('aria-label')).toBe('Details');
      expect(panel.contains(document.activeElement)).toBe(true);
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
      );
      expect((await ref.dismissed).reason).toBe('escape');
      expect(document.activeElement).toBe(trigger);
    } finally {
      trigger.remove();
    }
  });

  it('reopens projected content and continues reporting breakpoints', async () => {
    const f = TestBed.createComponent(Host);
    await f.whenStable();
    for (let i = 0; i < 2; i++) {
      f.componentInstance.open.set(true);
      await f.whenStable();
      expect(document.querySelector('.cdk-dialog-container')?.textContent).toContain(
        'Projected content',
      );
      expect(f.componentInstance.point()).toBe(0.5);
      document.querySelector<HTMLButtonElement>('[data-hy-sheet-handle]')!.click();
      await f.whenStable();
      expect(f.componentInstance.point()).toBe(1);
      f.componentInstance.open.set(false);
      await f.whenStable();
      await new Promise((r) => setTimeout(r));
    }
  });
});

it('releases a sheet even when the animation finished promise is suspended', async () => {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'animate');
  Object.defineProperty(HTMLElement.prototype, 'animate', {
    configurable: true,
    value: () => ({ cancel: vi.fn(), finished: new Promise<void>(() => {}) }),
  });
  try {
    const ref = TestBed.inject(HyBottomSheet).open<string>(Body, { label: 'Details' });
    TestBed.tick();
    await new Promise((resolve) => setTimeout(resolve));
    ref.close('done');
    expect(await ref.closed).toBe('done');
    expect(document.querySelector('.cdk-dialog-container')).toBeNull();
  } finally {
    TestBed.inject(Dialog).closeAll();
    if (descriptor) Object.defineProperty(HTMLElement.prototype, 'animate', descriptor);
    else Reflect.deleteProperty(HTMLElement.prototype, 'animate');
  }
});

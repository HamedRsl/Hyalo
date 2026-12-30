import { HyLocale, localeMessages, provideHyalo } from '@hyalo/angular/core';
import { Component, ViewEncapsulation, inject, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Dialog } from '@angular/cdk/dialog';
import { HY_DIALOG_DATA } from '@hyalo/angular/dialog';
import { HyMotion } from '@hyalo/angular/motion';
import {
  HY_BOTTOM_SHEET_MESSAGES,
  HyBottomSheet,
  type HyBottomSheetConfig,
  HyBottomSheetHost,
} from './bottom-sheet';
import { pointer } from '../src/testing/pointer';
import { expectNoAxeViolations } from '../src/testing/axe';
import { mockMobileViewport } from '../src/testing/mobile-viewport';
@Component({ template: '<p>{{ data }}</p><button type="button">Content action</button>' })
class Body {
  readonly data = inject(HY_DIALOG_DATA);
}
@Component({ template: '<label>Delivery note <input /></label>' })
class EditorBody {}
@Component({
  selector: 'hy-test-shadow-editor',
  encapsulation: ViewEncapsulation.ShadowDom,
  template: '<label>Delivery note <input /></label>',
})
class ShadowEditorBody {}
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
  it('keeps focus and the selected breakpoint when the keyboard covers the sheet', async () => {
    const { viewport, nextFrame, restore } = mockMobileViewport();
    const ref = TestBed.inject(HyBottomSheet).open(EditorBody, {
      label: 'Details',
      direction: 'rtl',
      initialBreakpoint: 0.5,
    });
    try {
      TestBed.tick();
      await ref.opened;
      const pane = document.querySelector<HTMLElement>('.hy-bottom-sheet-pane')!;
      const editor = pane.querySelector('input')!;
      editor.focus();
      viewport.height -= 220;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      expect(pane.style.marginBottom).toContain('--_hy-keyboard-overlap');
      expect(pane.style.maxHeight).toContain('--_hy-keyboard-viewport');
      expect(pane.style.getPropertyValue('--_hy-keyboard-overlap')).toBe('220px');
      expect(ref.breakpoint()).toBe(0.5);
      expect(document.activeElement).toBe(editor);
      ref.close();
      await ref.closed;
      expect(pane.style.getPropertyValue('--_hy-keyboard-overlap')).toBe('');
    } finally {
      restore();
    }
  });
  it('finishes a snap that is still moving when the software keyboard opens', async () => {
    const { viewport, nextFrame, restore } = mockMobileViewport();
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(400);
    TestBed.inject(HyMotion).setReduced(false);
    const ref = TestBed.inject(HyBottomSheet).open(EditorBody, {
      label: 'Details',
      initialBreakpoint: 0.5,
    });
    try {
      TestBed.tick();
      await ref.opened;
      const pane = document.querySelector<HTMLElement>('.hy-bottom-sheet-pane')!;
      const panel = pane.querySelector<HTMLElement>('.cdk-dialog-container')!;
      const offset = () => Number.parseFloat(panel.style.translate.split(' ')[1] ?? '0');
      expect(offset()).toBe(200);
      ref.snapTo(1);
      pane.querySelector<HTMLInputElement>('.body input')!.focus();
      viewport.height -= 220;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      expect(offset()).toBeGreaterThan(0);
      await vi.waitFor(() => expect(offset()).toBe(0), { timeout: 3000 });
      expect(ref.breakpoint()).toBe(1);
    } finally {
      TestBed.inject(HyMotion).setReduced(null);
      height.mockRestore();
      ref.close();
      await ref.closed;
      restore();
    }
  });

  it('fills the visible height while the keyboard is open and returns to its stop', async () => {
    const { viewport, nextFrame, restore } = mockMobileViewport();
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(400);
    const ref = TestBed.inject(HyBottomSheet).open(EditorBody, {
      label: 'Details',
      initialBreakpoint: 0.5,
    });
    try {
      TestBed.tick();
      await ref.opened;
      const pane = document.querySelector<HTMLElement>('.hy-bottom-sheet-pane')!;
      const panel = pane.querySelector<HTMLElement>('.cdk-dialog-container')!;
      const offset = () => Number.parseFloat(panel.style.translate.split(' ')[1] ?? '0');
      expect(offset()).toBe(200);
      pane.querySelector<HTMLInputElement>('.body input')!.focus();
      viewport.height -= 220;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      await vi.waitFor(() => expect(offset()).toBe(0), { timeout: 3000 });
      const handle = pane.querySelector<HTMLElement>('[data-hy-sheet-handle]')!;
      pointer(handle, 'pointerdown', 30, 100);
      pointer(handle, 'pointermove', 30, 120);
      expect(panel.hasAttribute('data-dragging')).toBe(true);
      pointer(handle, 'pointerup', 30, 120);
      await vi.waitFor(() => expect(offset()).toBe(0), { timeout: 3000 });
      expect(ref.breakpoint()).toBe(0.5);
      TestBed.tick();
      const body = pane.querySelector<HTMLElement>('.body')!;
      const editor = body.querySelector('input')!;
      vi.spyOn(body, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100));
      vi.spyOn(editor, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 110, 30, 25));
      const setScrollTop = vi.fn();
      Object.defineProperty(body, 'scrollTop', { get: () => 0, set: setScrollTop });
      viewport.height += 220;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      TestBed.tick();
      expect(setScrollTop).toHaveBeenCalledWith(51);
      await vi.waitFor(() => expect(offset()).toBe(200), { timeout: 3000 });
      expect(ref.breakpoint()).toBe(0.5);
    } finally {
      height.mockRestore();
      ref.close();
      await ref.closed;
      restore();
    }
  });

  it('dismisses by dragging the handle to the bottom while the keyboard is open', async () => {
    const { viewport, nextFrame, restore } = mockMobileViewport();
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(400);
    const ref = TestBed.inject(HyBottomSheet).open(EditorBody, {
      label: 'Details',
      breakpoints: [0, 0.5, 1],
    });
    const dismissed = vi.fn();
    void ref.dismissed.then(dismissed);
    try {
      TestBed.tick();
      await ref.opened;
      const pane = document.querySelector<HTMLElement>('.hy-bottom-sheet-pane')!;
      pane.querySelector<HTMLInputElement>('.body input')!.focus();
      viewport.height -= 220;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      const handle = pane.querySelector<HTMLElement>('[data-hy-sheet-handle]')!;
      pointer(handle, 'pointerdown', 30, 100);
      pointer(handle, 'pointermove', 30, 480);
      pointer(handle, 'pointerup', 30, 480);
      await vi.waitFor(() =>
        expect(dismissed).toHaveBeenCalledWith({ result: undefined, reason: 'gesture' }),
      );
    } finally {
      height.mockRestore();
      ref.close();
      await ref.closed;
      restore();
    }
  });

  describe('on a short screen', () => {
    const media = Object.assign(new EventTarget(), { matches: true });
    const panel = () => document.querySelector<HTMLElement>('.cdk-dialog-container')!;
    const offset = () => Number.parseFloat(panel().style.translate.split(' ')[1] ?? '0');
    const bodyHeight = () => document.querySelector<HTMLElement>('.body')!.style.maxBlockSize;
    const open = async (height: number, config: HyBottomSheetConfig = {}) => {
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(height);
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement,
      ) {
        return new DOMRect(0, this.matches('.body') ? 104 : 0, 100, 100);
      });
      const ref = TestBed.inject(HyBottomSheet).open(Body, {
        label: 'Details',
        breakpoints: [0, 0.35, 0.65, 1],
        ...config,
      });
      TestBed.tick();
      await ref.opened;
      TestBed.tick();
      return ref;
    };
    beforeEach(() => {
      media.matches = true;
      vi.stubGlobal('matchMedia', (query: string) =>
        query.includes('max-height') ? media : Object.assign(new EventTarget(), { matches: false }),
      );
    });
    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    it('keeps content in view at the lowest stop and the stops apart', async () => {
      const ref = await open(300);
      expect(offset()).toBeCloseTo(100);
      expect(Number.parseFloat(bodyHeight())).toBeCloseTo(96);
      ref.snapTo(0.65);
      await vi.waitFor(() => expect(offset()).toBeCloseTo(53.85, 1), { timeout: 3000 });
      ref.snapTo(1);
      await vi.waitFor(() => expect(offset()).toBe(0), { timeout: 3000 });
      expect(ref.breakpoint()).toBe(1);
    });

    it('returns to the configured stop when the screen is tall again', async () => {
      const ref = await open(300);
      expect(offset()).toBeCloseTo(100);
      media.matches = false;
      media.dispatchEvent(new Event('change'));
      await vi.waitFor(() => expect(offset()).toBeCloseTo(195), { timeout: 3000 });
      expect(ref.breakpoint()).toBe(0.35);
    });

    it('picks the stop closest to where a drag ends on screen', async () => {
      const ref = await open(300);
      const handle = panel().querySelector<HTMLElement>('[data-hy-sheet-handle]')!;
      pointer(handle, 'pointerdown', 30, 100);
      pointer(handle, 'pointermove', 30, 120);
      pointer(handle, 'pointerup', 30, 120);
      await vi.waitFor(() => expect(offset()).toBeCloseTo(100), { timeout: 3000 });
      expect(ref.breakpoint()).toBe(0.35);
    });

    it('keeps the stop after a small drag when every stop fills the sheet', async () => {
      const ref = await open(180);
      const handle = panel().querySelector<HTMLElement>('[data-hy-sheet-handle]')!;
      pointer(handle, 'pointerdown', 30, 100);
      pointer(handle, 'pointermove', 30, 114);
      pointer(handle, 'pointerup', 30, 114);
      await vi.waitFor(() => expect(offset()).toBe(0), { timeout: 3000 });
      expect(ref.breakpoint()).toBe(0.35);
    });

    it('scrolls the body natively when a partial stop needs the full height', async () => {
      await open(180, { scrollHandoff: true });
      expect(offset()).toBe(0);
      expect(panel().querySelector('.body-drag')).toBeNull();
    });
  });

  it('lets a partially open handoff sheet scroll while a software keyboard is visible', async () => {
    const { viewport, nextFrame, restore } = mockMobileViewport();
    const ref = TestBed.inject(HyBottomSheet).open(EditorBody, {
      label: 'Details',
      direction: 'rtl',
      initialBreakpoint: 0.5,
      scrollHandoff: true,
    });
    try {
      TestBed.tick();
      await ref.opened;
      const pane = document.querySelector<HTMLElement>('.hy-bottom-sheet-pane')!;
      const body = pane.querySelector<HTMLElement>('.body')!;
      const editor = body.querySelector('input')!;
      expect(body.classList.contains('body-drag')).toBe(true);
      editor.focus();
      viewport.height -= 220;
      viewport.offsetTop = 220;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      TestBed.tick();
      expect(body.classList.contains('body-drag')).toBe(false);
      expect(ref.breakpoint()).toBe(0.5);
      expect(document.activeElement).toBe(editor);
      pointer(body, 'pointerdown', 30, 200);
      pointer(body, 'pointermove', 30, 30);
      expect(pane.querySelector('.cdk-dialog-container')!.hasAttribute('data-dragging')).toBe(
        false,
      );
      pointer(body, 'pointercancel', 30, 30);
      viewport.height += 220;
      viewport.offsetTop = 0;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      TestBed.tick();
      expect(body.classList.contains('body-drag')).toBe(true);
      expect(ref.breakpoint()).toBe(0.5);
    } finally {
      ref.close();
      await ref.closed;
      restore();
    }
  });
  it('restores intrinsic and unbounded heights after dismissing the keyboard', async () => {
    const { viewport, nextFrame, restore } = mockMobileViewport();
    const ref = TestBed.inject(HyBottomSheet).open(EditorBody, {
      label: 'Details',
      minHeight: 'min-content',
      maxHeight: 'none',
    });
    try {
      TestBed.tick();
      await ref.opened;
      const pane = document.querySelector<HTMLElement>('.hy-bottom-sheet-pane')!;
      expect(pane.style.minHeight).toBe('min-content');
      expect(pane.style.maxHeight).toBe('none');

      const editor = pane.querySelector('input')!;
      editor.focus();
      viewport.height -= 220;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      expect(pane.style.maxHeight).toContain('--_hy-keyboard-viewport');

      viewport.height += 220;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      expect(pane.style.minHeight).toBe('min-content');
      expect(pane.style.maxHeight).toBe('none');
      ref.close();
      await ref.closed;
    } finally {
      restore();
    }
  });

  it('scrolls a focused shadow-root input into the visible sheet body', async () => {
    const { viewport, nextFrame, restore } = mockMobileViewport();
    const ref = TestBed.inject(HyBottomSheet).open(ShadowEditorBody, {
      label: 'Details',
      initialBreakpoint: 0.5,
    });
    try {
      TestBed.tick();
      await ref.opened;
      const pane = document.querySelector<HTMLElement>('.hy-bottom-sheet-pane')!;
      const body = pane.querySelector<HTMLElement>('.body')!;
      const host = pane.querySelector<HTMLElement>('hy-test-shadow-editor')!;
      const editor = host.shadowRoot!.querySelector('input')!;
      vi.spyOn(body, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100));
      vi.spyOn(editor, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 110, 30, 25));
      const setScrollTop = vi.fn();
      Object.defineProperty(body, 'scrollTop', { get: () => 0, set: setScrollTop });

      editor.focus();
      viewport.height -= 220;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      TestBed.tick();
      expect(document.activeElement).toBe(host);
      expect(pane.style.getPropertyValue('--_hy-keyboard-overlap')).toBe('220px');
      // 35px to reveal the field, plus the 16px gap for its focus ring.
      expect(setScrollTop).toHaveBeenCalledWith(51);
      expect(ref.breakpoint()).toBe(0.5);
      ref.close();
      await ref.closed;
    } finally {
      restore();
    }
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

it('localizes default sheet controls and preserves configured labels', async () => {
  TestBed.configureTestingModule({
    providers: [
      provideHyalo({
        locale: 'de',
        messages: [
          localeMessages('de', HY_BOTTOM_SHEET_MESSAGES, {
            handle: 'Größe ändern',
            close: 'Schließen',
          }),
        ],
      }),
    ],
  });
  TestBed.inject(HyMotion).setReduced(true);
  const service = TestBed.inject(HyBottomSheet);
  const ref = service.open(Body, { label: 'Delivery', closeLabel: 'Finish' });
  TestBed.tick();
  const handle = document.querySelector('[data-hy-sheet-handle]')!;
  expect(handle.getAttribute('aria-label')).toBe('Größe ändern');
  expect(
    document.querySelector('.hy-sheet-panel .close')?.textContent?.trim() ??
      document
        .querySelector('[data-hy-sheet-handle]')!
        .parentElement!.querySelector('.close')!
        .textContent!.trim(),
  ).toBe('Finish');
  TestBed.inject(HyLocale).setLocale('fa');
  TestBed.tick();
  expect(handle.getAttribute('aria-label')).toBe('تغییر اندازه پنجره');
  ref.close();
  await ref.closed;
});

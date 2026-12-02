import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HY_DIALOG_DATA, HyDialogRef } from '@hyalo/angular/dialog';
import { HyLightboxView } from './lightbox';

function createViewer() {
  const indexChange = vi.fn();
  TestBed.configureTestingModule({
    providers: [
      {
        provide: HY_DIALOG_DATA,
        useValue: {
          images: [
            { src: 'one.jpg', alt: 'One' },
            { src: 'two.jpg', alt: 'Two' },
          ],
          indexChange,
          slideshowInterval: 100,
        },
      },
      { provide: HyDialogRef, useValue: { close: vi.fn() } },
    ],
  });
  return { fixture: TestBed.createComponent(HyLightboxView), indexChange };
}

@Component({
  imports: [HyLightboxView],
  template: `<div [attr.dir]="dir()"><hy-lightbox-view /></div>`,
})
class DirectionHost {
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
}

/** Renders the viewer on the middle of three images inside a `dir` wrapper. */
async function createDirectionViewer(dir: 'ltr' | 'rtl') {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: HY_DIALOG_DATA,
        useValue: {
          images: [
            { src: 'one.jpg', alt: 'One' },
            { src: 'two.jpg', alt: 'Two' },
            { src: 'three.jpg', alt: 'Three' },
          ],
          index: 1,
        },
      },
      { provide: HyDialogRef, useValue: { close: vi.fn() } },
    ],
  });
  const fixture = TestBed.createComponent(DirectionHost);
  fixture.componentInstance.dir.set(dir);
  await fixture.whenStable();
  const host = fixture.nativeElement.querySelector('hy-lightbox-view') as HTMLElement;
  const viewer = fixture.debugElement.query(By.directive(HyLightboxView))
    .componentInstance as HyLightboxView;
  return { fixture, host, viewer };
}

describe('lightbox arrow keys by reading direction', () => {
  it('goes to the next image with the arrow that points to the end of the line', async () => {
    const indexAfter = async (dir: 'ltr' | 'rtl', key: string) => {
      TestBed.resetTestingModule();
      const { fixture, host, viewer } = await createDirectionViewer(dir);
      host.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      const index = viewer.index();
      fixture.destroy();
      return index;
    };
    expect(await indexAfter('ltr', 'ArrowRight')).toBe(2);
    expect(await indexAfter('ltr', 'ArrowLeft')).toBe(0);
    expect(await indexAfter('rtl', 'ArrowRight')).toBe(0);
    expect(await indexAfter('rtl', 'ArrowLeft')).toBe(2);
  });

  it('pans a zoomed image physically, in both directions, without changing the image', async () => {
    const panAfter = async (dir: 'ltr' | 'rtl', key: string) => {
      TestBed.resetTestingModule();
      const { fixture, host, viewer } = await createDirectionViewer(dir);
      const stage = host.querySelector('.stage') as HTMLElement;
      Object.defineProperties(stage, { clientWidth: { value: 100 }, clientHeight: { value: 100 } });
      Object.defineProperties(stage.querySelector('img')!, {
        offsetWidth: { value: 400 },
        offsetHeight: { value: 300 },
      });
      viewer.zoomIn();
      viewer.zoomIn();
      await fixture.whenStable();
      stage.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      const result = { x: viewer.transform().x, index: viewer.index() };
      fixture.destroy();
      return result;
    };
    expect(await panAfter('ltr', 'ArrowLeft')).toEqual({ x: -32, index: 1 });
    expect(await panAfter('ltr', 'ArrowRight')).toEqual({ x: 32, index: 1 });
    expect(await panAfter('rtl', 'ArrowLeft')).toEqual({ x: -32, index: 1 });
    expect(await panAfter('rtl', 'ArrowRight')).toEqual({ x: 32, index: 1 });
  });
});

describe('lightbox viewer controls', () => {
  it('renders zoom and rotation, resets transforms on navigation, and publishes live index', async () => {
    const { fixture, indexChange } = createViewer();
    await fixture.whenStable();
    fixture.componentInstance.zoomIn();
    fixture.componentInstance.rotate();
    await fixture.whenStable();
    const image: HTMLImageElement = fixture.nativeElement.querySelector('img');
    expect(image.style.transform).toBe('translate(0px, 0px) rotate(90deg) scale(1.25, 1.25)');
    fixture.componentInstance.goTo(1);
    await fixture.whenStable();
    expect(image.src).toContain('two.jpg');
    expect(image.style.transform).toBe('translate(0px, 0px) rotate(0deg) scale(1, 1)');
    expect(indexChange).toHaveBeenLastCalledWith(1);
  });
  it('advances slideshow and stops at the last image and on destruction', async () => {
    const { fixture } = createViewer();
    await fixture.whenStable();
    vi.useFakeTimers();
    try {
      fixture.componentInstance.play();
      vi.advanceTimersByTime(100);
      expect(fixture.componentInstance.index()).toBe(1);
      vi.advanceTimersByTime(100);
      expect(fixture.componentInstance.playing()).toBe(false);
      fixture.destroy();
      fixture.componentInstance.play();
      expect(fixture.componentInstance.playing()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

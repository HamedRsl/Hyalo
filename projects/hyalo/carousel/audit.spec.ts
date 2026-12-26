import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideHyalo } from '@hyalo/angular/core';
import { HyMotion } from '@hyalo/angular/motion';
import { HY_CAROUSEL, HyCarousel } from './carousel';

@Component({
  imports: [HY_CAROUSEL],
  template: `<hy-carousel [autoplayInterval]="100" [orientation]="orientation()" [mode]="mode()"
    ><hy-slide label="One">One</hy-slide><hy-slide label="Two">Two</hy-slide
    ><hy-slide label="Three">Three</hy-slide></hy-carousel
  >`,
})
class Host {
  readonly orientation = signal<'horizontal' | 'vertical'>('horizontal');
  readonly mode = signal<'slide' | 'fade'>('slide');
}

@Component({
  imports: [HY_CAROUSEL],
  template: `<hy-carousel
    [autoplay]="auto()"
    [autoplayInterval]="interval()"
    loop
    navigation="none"
    pagination="none"
    ><hy-slide label="One">One</hy-slide><hy-slide label="Two">Two</hy-slide></hy-carousel
  >`,
})
class AutoplayHost {
  readonly auto = signal(true);
  readonly interval = signal(100);
}

@Component({
  imports: [HY_CAROUSEL],
  template: `<hy-carousel [responsive]="widths()"
    ><hy-slide label="One">One</hy-slide><hy-slide label="Two">Two</hy-slide
    ><hy-slide label="Three">Three</hy-slide></hy-carousel
  >`,
})
class ResponsiveHost {
  readonly widths = signal<readonly { minWidth: number; visibleSlides: number }[]>([
    { minWidth: 600, visibleSlides: 2 },
  ]);
}
async function setup() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const debug = fixture.debugElement.query(By.directive(HyCarousel));
  return {
    fixture,
    carousel: debug.componentInstance as HyCarousel,
    debug,
    viewport: debug.nativeElement.querySelector('.viewport') as HTMLElement,
  };
}
describe('carousel autoplay policy', () => {
  it('uses container breakpoints and clamps index when a larger page fits', async () => {
    let resize!: ResizeObserverCallback;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          resize = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    try {
      const fixture = TestBed.createComponent(ResponsiveHost);
      await fixture.whenStable();
      const debug = fixture.debugElement.query(By.directive(HyCarousel));
      const carousel = debug.componentInstance as HyCarousel;
      carousel.goTo(2, false);
      resize([{ contentRect: { width: 700 } } as ResizeObserverEntry], {} as ResizeObserver);
      await fixture.whenStable();
      expect(debug.nativeElement.style.getPropertyValue('--hy-carousel-visible')).toBe('2');
      expect(carousel.index()).toBe(1);
      resize([{ contentRect: { width: 400 } } as ResizeObserverEntry], {} as ResizeObserver);
      await fixture.whenStable();
      expect(debug.nativeElement.style.getPropertyValue('--hy-carousel-visible')).toBe('1');
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('uses vertical scroll geometry and ArrowDown navigation', async () => {
    const { fixture, carousel, debug, viewport } = await setup();
    fixture.componentInstance.orientation.set('vertical');
    await fixture.whenStable();
    expect(debug.nativeElement.getAttribute('data-orientation')).toBe('vertical');
    const scroll = vi.fn();
    viewport.scrollBy = scroll;
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      right: 300,
    } as DOMRect);
    vi.spyOn(viewport.children[1]!, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 200,
      right: 300,
    } as DOMRect);
    viewport.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(carousel.current()).toBe(1);
    expect(scroll).toHaveBeenLastCalledWith({ top: 200, behavior: 'instant' });
  });
  it('emits completion only when the requested scroll actually settles', async () => {
    const { carousel, viewport } = await setup();
    const completed = vi.fn();
    carousel.transitionCompleted.subscribe(completed);
    viewport.scrollBy = vi.fn();
    let offset = 200;
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0 } as DOMRect);
    vi.spyOn(viewport.children[1]!, 'getBoundingClientRect').mockImplementation(
      () => ({ x: offset, y: 0 }) as DOMRect,
    );
    carousel.goTo(1);
    expect(completed).not.toHaveBeenCalled();
    viewport.dispatchEvent(new Event('scrollend'));
    expect(completed).not.toHaveBeenCalled();
    offset = 0;
    viewport.dispatchEvent(new Event('scrollend'));
    expect(completed).toHaveBeenCalledExactlyOnceWith(1);
    viewport.dispatchEvent(new Event('scrollend'));
    expect(completed).toHaveBeenCalledTimes(1);
  });
  it('preserves pending completion when an animated target is requested again', async () => {
    const { carousel, viewport } = await setup();
    const completed = vi.fn();
    carousel.transitionCompleted.subscribe(completed);
    viewport.scrollBy = vi.fn();
    let offset = 200;
    vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0 } as DOMRect);
    vi.spyOn(viewport.children[1]!, 'getBoundingClientRect').mockImplementation(
      () => ({ x: offset, y: 0 }) as DOMRect,
    );
    carousel.goTo(1);
    carousel.goTo(1);
    expect(completed).not.toHaveBeenCalled();
    offset = 0;
    viewport.dispatchEvent(new Event('scrollend'));
    expect(completed).toHaveBeenCalledExactlyOnceWith(1);
    carousel.goTo(1);
    viewport.dispatchEvent(new Event('scrollend'));
    expect(completed).toHaveBeenCalledTimes(1);
  });
  it('completes fade only at the active slide opacity boundary', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ fidelity: 'high' })] });
    const { fixture, carousel, viewport } = await setup();
    fixture.componentInstance.mode.set('fade');
    await fixture.whenStable();
    const completed = vi.fn();
    carousel.transitionCompleted.subscribe(completed);
    carousel.goTo(1);
    carousel.goTo(1);
    await fixture.whenStable();
    expect(completed).not.toHaveBeenCalled();
    const end = new Event('transitionend', { bubbles: true });
    Object.defineProperty(end, 'propertyName', { value: 'opacity' });
    viewport.children[1]!.dispatchEvent(end);
    expect(completed).toHaveBeenCalledExactlyOnceWith(1);
  });
  it('completes non-animated changes after rendering rather than model mutation', async () => {
    const { fixture, carousel } = await setup();
    const completed = vi.fn();
    carousel.transitionCompleted.subscribe(completed);
    carousel.goTo(1, false);
    expect(completed).not.toHaveBeenCalled();
    await fixture.whenStable();
    expect(completed).toHaveBeenCalledExactlyOnceWith(1);
  });
  it('settles a fade even when the browser omits the opacity transition event', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ fidelity: 'high' })] });
    const { fixture, carousel, viewport } = await setup();
    fixture.componentInstance.mode.set('fade');
    await fixture.whenStable();
    const completed = vi.fn();
    carousel.transitionCompleted.subscribe(completed);
    const slide = viewport.children[1] as HTMLElement;
    slide.style.transitionDuration = '0.04s';
    carousel.goTo(1);
    await fixture.whenStable();
    await vi.waitFor(() => expect(completed).toHaveBeenCalledExactlyOnceWith(1), { timeout: 1000 });
  });
  it('provides a persistent rotation toggle and never restarts after focus, touch or reduced motion', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ fidelity: 'high' })] });
    const { fixture, carousel, debug, viewport } = await setup();
    vi.useFakeTimers();
    try {
      carousel.play();
      fixture.detectChanges();
      const button = debug.nativeElement.querySelector('.rotation-toggle') as HTMLButtonElement;
      expect(button).not.toBeNull();
      expect(button.getAttribute('aria-label')).toBe('Stop slide rotation');
      expect(debug.nativeElement.querySelector('[aria-live="off"]')).not.toBeNull();
      button.click();
      fixture.detectChanges();
      expect(carousel.playing()).toBe(false);
      expect(button.getAttribute('aria-label')).toBe('Start slide rotation');
      button.click();
      expect(carousel.playing()).toBe(true);
      viewport.dispatchEvent(
        new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }),
      );
      expect(carousel.playing()).toBe(false);
      button.click();
      TestBed.inject(HyMotion).setReduced(true);
      fixture.detectChanges();
      vi.advanceTimersByTime(300);
      expect(carousel.current()).toBe(0);
      expect(carousel.playing()).toBe(false);
      TestBed.inject(HyMotion).setReduced(null);
      fixture.detectChanges();
      expect(carousel.playing()).toBe(false);
      button.click();
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      fixture.detectChanges();
      vi.advanceTimersByTime(300);
      expect(carousel.current()).toBe(0);
      vi.restoreAllMocks();
      document.dispatchEvent(new Event('visibilitychange'));
      fixture.detectChanges();
      vi.advanceTimersByTime(100);
      expect(carousel.current()).toBe(1);
    } finally {
      vi.restoreAllMocks();
      TestBed.inject(HyMotion).setReduced(null);
      vi.useRealTimers();
      fixture.destroy();
    }
  });

  it('rotates on low fidelity, where only the transitions are dropped', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ fidelity: 'low' })] });
    const { fixture, carousel } = await setup();
    vi.useFakeTimers();
    try {
      carousel.play();
      expect(carousel.playing()).toBe(true);
    } finally {
      vi.useRealTimers();
      fixture.destroy();
    }
  });

  it('starts autoplay when it is visible, waits off-screen and carries on when it is back', async () => {
    let report!: (visible: boolean) => void;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(private readonly callback: IntersectionObserverCallback) {}
        observe(target: Element): void {
          report = (visible) =>
            this.callback(
              [{ target, isIntersecting: visible } as IntersectionObserverEntry],
              this as unknown as IntersectionObserver,
            );
        }
        unobserve(): void {}
        disconnect(): void {}
        takeRecords(): IntersectionObserverEntry[] {
          return [];
        }
      },
    );
    TestBed.configureTestingModule({ providers: [provideHyalo({ fidelity: 'high' })] });
    const fixture = TestBed.createComponent(AutoplayHost);
    await fixture.whenStable();
    const carousel = fixture.debugElement.query(By.directive(HyCarousel))
      .componentInstance as HyCarousel;
    vi.useFakeTimers();
    try {
      expect(carousel.playing()).toBe(false);
      report(true);
      fixture.detectChanges();
      expect(carousel.playing()).toBe(true);
      vi.advanceTimersByTime(100);
      expect(carousel.current()).toBe(1);
      report(false);
      fixture.detectChanges();
      vi.advanceTimersByTime(500);
      expect(carousel.current()).toBe(1);
      report(true);
      fixture.componentInstance.interval.set(200);
      fixture.detectChanges();
      vi.advanceTimersByTime(100);
      expect(carousel.current()).toBe(1);
      vi.advanceTimersByTime(100);
      expect(carousel.current()).toBe(0);
      // A pause by the user is kept across visibility changes.
      carousel.pause();
      report(false);
      fixture.detectChanges();
      report(true);
      fixture.detectChanges();
      vi.advanceTimersByTime(500);
      expect(carousel.playing()).toBe(false);
      // play() while off-screen starts once the carousel is seen.
      report(false);
      fixture.detectChanges();
      carousel.play();
      vi.advanceTimersByTime(500);
      expect(carousel.current()).toBe(0);
      report(true);
      fixture.detectChanges();
      vi.advanceTimersByTime(200);
      expect(carousel.current()).toBe(1);
      fixture.componentInstance.auto.set(false);
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.rotation-toggle')).toBeNull();
      fixture.componentInstance.auto.set(true);
      fixture.detectChanges();
      expect(carousel.playing()).toBe(true);
    } finally {
      fixture.destroy();
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('keeps rotating while the page scrolls past and pauses for a wheel along the slides', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ fidelity: 'high' })] });
    const { fixture, carousel, viewport } = await setup();
    carousel.play();
    viewport.dispatchEvent(new WheelEvent('wheel', { deltaY: 80, bubbles: true }));
    expect(carousel.playing()).toBe(true);
    viewport.dispatchEvent(new WheelEvent('wheel', { deltaX: 80, bubbles: true }));
    expect(carousel.playing()).toBe(false);
    fixture.destroy();
  });

  it('keeps the rotation toggle focusable when the last slide stops rotation', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ fidelity: 'high' })] });
    const { fixture, carousel, debug } = await setup();
    document.body.append(fixture.nativeElement);
    try {
      carousel.play();
      fixture.detectChanges();
      const button = debug.nativeElement.querySelector('.rotation-toggle') as HTMLButtonElement;
      button.focus();
      carousel.play();
      carousel.goTo(2);
      await fixture.whenStable();
      expect(carousel.playing()).toBe(false);
      expect(button.getAttribute('aria-disabled')).toBe('true');
      expect(button.disabled).toBe(false);
      expect(document.activeElement).toBe(button);
    } finally {
      fixture.destroy();
    }
  });

  it('preserves a touch stop intent when focus stops rotation before the actual click', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ fidelity: 'high' })] });
    const { fixture, carousel, debug } = await setup();
    carousel.play();
    fixture.detectChanges();
    const button = debug.nativeElement.querySelector('.rotation-toggle') as HTMLButtonElement;
    button.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    button.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(carousel.playing()).toBe(false);
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(carousel.playing()).toBe(false);
    button.click();
    expect(carousel.playing()).toBe(true);
    fixture.destroy();
  });
  it('plays, pauses for focus, resumes explicitly, stops at the edge and cleans up', async () => {
    const { fixture, carousel, viewport } = await setup();
    vi.useFakeTimers();
    try {
      carousel.play();
      vi.advanceTimersByTime(100);
      expect(carousel.current()).toBe(1);
      viewport.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      vi.advanceTimersByTime(300);
      expect(carousel.current()).toBe(1);
      expect(carousel.playing()).toBe(false);
      carousel.play();
      vi.advanceTimersByTime(100);
      expect(carousel.current()).toBe(2);
      expect(carousel.playing()).toBe(false);
      fixture.destroy();
      carousel.play();
      expect(carousel.playing()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

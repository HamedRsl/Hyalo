import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHyalo } from '@hyalo/angular/core';
import { HyMotion } from '@hyalo/angular/motion';
import { HySplitText } from './split-text';
import { expectNoAxeViolations } from '../src/testing/axe';

@Component({
  imports: [HySplitText],
  template: `<hy-split-text [text]="headline()" />`,
})
class Host {
  readonly headline = signal('Built for glass');
}

describe('HySplitText', () => {
  beforeEach(() => {
    // Pin the tier so motion is on, whatever the number of cores.
    TestBed.configureTestingModule({ providers: [provideHyalo({ fidelity: 'high' })] });
    TestBed.inject(HyMotion).setReduced(false);
  });

  afterEach(() => {
    TestBed.inject(HyMotion).setReduced(null);
    vi.unstubAllGlobals();
  });

  it('renders accessible text, marks the visual copy aria-hidden, and passes axe', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const accessible = fixture.nativeElement.querySelector('.accessible') as HTMLElement | null;
    const visual = fixture.nativeElement.querySelector('.visual') as HTMLElement | null;
    expect(accessible?.textContent?.trim()).toBe('Built for glass');
    expect(visual?.getAttribute('aria-hidden')).toBe('true');
    // The visible copy shows the same words. jsdom has no IntersectionObserver, so it is shown at once.
    expect(visual?.textContent?.trim()).toBe('Built for glass');
    const host = fixture.nativeElement.querySelector('hy-split-text') as HTMLElement;
    expect(host.getAttribute('data-shown')).toBe('true');

    await expectNoAxeViolations(fixture.nativeElement);
  });

  it('updates both copies when the text changes', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    fixture.componentInstance.headline.set('Made to be seen');
    await fixture.whenStable();

    const copies = fixture.nativeElement.querySelectorAll('.accessible, .visual');
    expect(copies.length).toBe(2);
    for (const copy of copies) expect(copy.textContent?.trim()).toBe('Made to be seen');
  });

  it('reveals only after the headline enters the viewport when motion is enabled', async () => {
    let reportIntersection: IntersectionObserverCallback | undefined;
    const observe = vi.fn<(target: Element) => void>();
    let observer: IntersectionObserver | undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: IntersectionObserverCallback) {
          reportIntersection = callback;
          observer = this as unknown as IntersectionObserver;
        }
        observe = observe;
        disconnect(): void {}
      },
    );
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const host = fixture.nativeElement.querySelector('hy-split-text') as HTMLElement;
    expect(observe).toHaveBeenCalledWith(host);
    expect(host.getAttribute('data-shown')).toBe('false');
    expect(fixture.nativeElement.querySelectorAll('.visual .line').length).toBeGreaterThan(0);

    if (!reportIntersection || !observer)
      throw new Error('IntersectionObserver was not initialized');
    const entry = (isIntersecting: boolean): IntersectionObserverEntry => ({
      target: host,
      isIntersecting,
      boundingClientRect: host.getBoundingClientRect(),
      intersectionRect: new DOMRect(),
      rootBounds: null,
      intersectionRatio: isIntersecting ? 1 : 0,
      time: 0,
    });
    reportIntersection([entry(false)], observer);
    await fixture.whenStable();
    expect(host.getAttribute('data-shown')).toBe('false');

    reportIntersection([entry(true)], observer);
    await fixture.whenStable();
    expect(host.getAttribute('data-shown')).toBe('true');
  });

  it('reveals outside the viewport when motion is reduced', async () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe(): void {}
        disconnect(): void {}
      },
    );
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const host = fixture.nativeElement.querySelector('hy-split-text') as HTMLElement;
    expect(host.getAttribute('data-shown')).toBe('false');

    TestBed.inject(HyMotion).setReduced(true);
    await fixture.whenStable();
    expect(host.getAttribute('data-shown')).toBe('true');
  });
});

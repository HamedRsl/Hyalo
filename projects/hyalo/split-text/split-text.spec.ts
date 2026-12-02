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

  it('waits for the viewport before revealing, unless motion is off', async () => {
    // An observer that never reports the headline as visible.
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
    expect(fixture.nativeElement.querySelectorAll('.visual .line').length).toBeGreaterThan(0);

    TestBed.inject(HyMotion).setReduced(true);
    await fixture.whenStable();
    expect(host.getAttribute('data-shown')).toBe('true');
  });
});

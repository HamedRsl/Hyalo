import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHyalo } from '@hyalo/angular/core';
import { HyMotion } from '@hyalo/angular/motion';
import { HyMarquee, HyMarqueeItem } from './marquee';
import { expectNoAxeViolations } from '../src/testing/axe';

@Component({
  imports: [HyMarquee, HyMarqueeItem],
  template: `<hy-marquee label="Partner logos">
    <ng-template hyMarqueeItem><span>Alpha</span></ng-template>
    <ng-template hyMarqueeItem><span>Beta</span></ng-template>
  </hy-marquee>`,
})
class Host {}

describe('HyMarquee', () => {
  beforeEach(() => {
    // Pin the tier: on a machine with two or fewer cores Hyalo detects low fidelity and turns motion off.
    TestBed.configureTestingModule({ providers: [provideHyalo({ fidelity: 'high' })] });
    TestBed.inject(HyMotion).setReduced(false);
  });

  afterEach(() => {
    TestBed.inject(HyMotion).setReduced(null);
  });

  it('renders items, toggles pause/play aria-pressed state, and passes axe', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const hostEl = fixture.nativeElement.querySelector('hy-marquee') as HTMLElement;
    const group = fixture.nativeElement.querySelector('[role="group"]') as HTMLElement | null;
    expect(group?.getAttribute('aria-label')).toBe('Partner logos');
    expect(group?.textContent).toContain('Alpha');
    expect(hostEl.getAttribute('data-running')).toBe('true');
    // The second copy only fills the loop: screen readers and the keyboard must skip it.
    const copy = fixture.nativeElement.querySelector('.copy') as HTMLElement;
    expect(copy.getAttribute('aria-hidden')).toBe('true');
    expect(copy.hasAttribute('inert')).toBe(true);

    const toggle = fixture.nativeElement.querySelector('button') as HTMLButtonElement | null;
    expect(toggle?.getAttribute('aria-pressed')).toBe('false');
    expect(toggle?.textContent?.trim()).toBe('Pause animation');

    toggle?.click();
    await fixture.whenStable();
    expect(toggle?.getAttribute('aria-pressed')).toBe('true');
    expect(toggle?.textContent?.trim()).toBe('Play animation');
    expect(hostEl.getAttribute('data-running')).toBe('false');

    toggle?.click();
    await fixture.whenStable();
    expect(toggle?.getAttribute('aria-pressed')).toBe('false');
    expect(toggle?.textContent?.trim()).toBe('Pause animation');
    expect(hostEl.getAttribute('data-running')).toBe('true');

    await expectNoAxeViolations(fixture.nativeElement);
  });

  it('stays still and shows no pause button under reduced motion', async () => {
    TestBed.inject(HyMotion).setReduced(true);
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const hostEl = fixture.nativeElement.querySelector('hy-marquee') as HTMLElement;
    expect(hostEl.getAttribute('data-motion')).toBe('false');
    expect(hostEl.getAttribute('data-running')).toBe('false');
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="group"]')?.textContent).toContain('Alpha');
  });
});

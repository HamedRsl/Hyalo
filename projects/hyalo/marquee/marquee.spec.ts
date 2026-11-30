import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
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
  it('renders items inside an accessible group and passes axe', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const group = fixture.nativeElement.querySelector('[role="group"]') as HTMLElement | null;
    expect(group?.getAttribute('aria-label')).toBe('Partner logos');
    expect(group?.textContent).toContain('Alpha');

    await expectNoAxeViolations(fixture.nativeElement);
  });
});

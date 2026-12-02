import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HyLink } from './link';
import { expectNoAxeViolations } from '../src/testing/axe';

@Component({
  imports: [HyLink],
  template: `<a hyLink href="/docs">Documentation</a>`,
})
class Host {}

describe('HyLink', () => {
  it('renders an accessible link', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const link = fixture.debugElement.query(By.directive(HyLink)).nativeElement as HTMLAnchorElement;
    expect(link.textContent?.trim()).toBe('Documentation');
    expect(link.getAttribute('href')).toBe('/docs');

    await expectNoAxeViolations(fixture.nativeElement);
  });
});

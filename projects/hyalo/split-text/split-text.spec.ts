import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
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
  it('renders accessible text and passes axe', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const accessible = fixture.nativeElement.querySelector('.accessible') as HTMLElement | null;
    expect(accessible?.textContent?.trim()).toBe('Built for glass');

    await expectNoAxeViolations(fixture.nativeElement);
  });
});

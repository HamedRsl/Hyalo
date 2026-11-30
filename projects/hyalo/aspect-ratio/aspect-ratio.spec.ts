import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HyAspectRatio } from './aspect-ratio';
import { expectNoAxeViolations } from '../src/testing/axe';

@Component({
  imports: [HyAspectRatio],
  template: `<hy-aspect-ratio [ratio]="ratio()">
    <img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==" alt="Sample" />
  </hy-aspect-ratio>`,
})
class Host {
  readonly ratio = signal(16 / 9);
}

describe('HyAspectRatio', () => {
  it('applies the aspect ratio input and passes axe', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const de = fixture.debugElement.query(By.directive(HyAspectRatio));
    const comp = de.componentInstance as HyAspectRatio;
    expect(comp.ratio()).toBeCloseTo(16 / 9, 4);

    fixture.componentInstance.ratio.set(4 / 3);
    await fixture.whenStable();
    expect(comp.ratio()).toBeCloseTo(4 / 3, 4);

    await expectNoAxeViolations(fixture.nativeElement);
  });
});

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
  it('applies the host aspect-ratio style, falls back to 16/9 on invalid ratios, and passes axe', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const hostEl = fixture.debugElement.query(By.directive(HyAspectRatio))
      .nativeElement as HTMLElement;
    expect(parseFloat(hostEl.style.aspectRatio)).toBeCloseTo(16 / 9, 4);

    fixture.componentInstance.ratio.set(4 / 3);
    await fixture.whenStable();
    expect(parseFloat(hostEl.style.aspectRatio)).toBeCloseTo(4 / 3, 4);

    for (const invalidRatio of [0, -2, Number.NaN]) {
      fixture.componentInstance.ratio.set(invalidRatio);
      await fixture.whenStable();
      expect(parseFloat(hostEl.style.aspectRatio)).toBeCloseTo(16 / 9, 4);
    }

    await expectNoAxeViolations(fixture.nativeElement);
  });
});

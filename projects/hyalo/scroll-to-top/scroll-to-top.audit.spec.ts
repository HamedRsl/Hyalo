import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { describe, expect, it, vi } from 'vitest';
import { HyMotion } from '@hyalo/angular/motion';
import { HyScrollToTop } from './scroll-to-top';
@Component({
  imports: [HyScrollToTop],
  template: `<ng-template #icon><b>UP</b></ng-template
    ><hy-scroll-to-top [iconTemplate]="icon" [threshold]="-1" behavior="smooth" />`,
})
class Host {}
describe('scroll-to-top audit', () => {
  it('restores a temporary heading tabindex once on repeated clicks and on destroy', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const heading = document.createElement('h1');
    heading.id = 'scroll-audit-target';
    document.body.prepend(heading);
    const component = fixture.debugElement.query(By.directive(HyScrollToTop))
      .componentInstance as HyScrollToTop;
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    try {
      component.scroll();
      component.scroll();
      expect(heading.getAttribute('tabindex')).toBe('-1');
      heading.blur();
      expect(heading.hasAttribute('tabindex')).toBe(false);
      component.scroll();
      fixture.destroy();
      expect(heading.hasAttribute('tabindex')).toBe(false);
    } finally {
      heading.remove();
      scroll.mockRestore();
    }
  });

  it('preserves author tabindex and does not overwrite author updates on cleanup', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const heading = document.createElement('h1');
    heading.tabIndex = 0;
    document.body.prepend(heading);
    const component = fixture.debugElement.query(By.directive(HyScrollToTop))
      .componentInstance as HyScrollToTop;
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    try {
      component.scroll();
      expect(heading.tabIndex).toBe(0);
      heading.tabIndex = 2;
      fixture.destroy();
      expect(heading.tabIndex).toBe(2);
    } finally {
      heading.remove();
      scroll.mockRestore();
    }
  });

  it('renders a custom icon and honors reduced motion over requested smooth behavior', async () => {
    const f = TestBed.createComponent(Host);
    await f.whenStable();
    const component = f.debugElement.query(By.directive(HyScrollToTop))
      .componentInstance as HyScrollToTop;
    expect(f.nativeElement.querySelector('button').textContent).toContain('UP');
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const reduced = vi.spyOn(TestBed.inject(HyMotion), 'reduced').mockReturnValue(true);
    component.scroll();
    expect(scroll).toHaveBeenLastCalledWith({ top: 0, behavior: 'instant' });
    reduced.mockReturnValue(false);
    component.scroll();
    expect(scroll).toHaveBeenLastCalledWith({ top: 0, behavior: 'smooth' });
    reduced.mockRestore();
    scroll.mockRestore();
  });
});

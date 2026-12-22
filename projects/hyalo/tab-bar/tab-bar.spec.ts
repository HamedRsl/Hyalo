import { TestBed } from '@angular/core/testing';
import { HyTabBar } from './tab-bar';
import { expectNoAxeViolations } from '../src/testing/axe';
import { mockMobileViewport } from '../src/testing/mobile-viewport';
describe('HyTabBar', () => {
  it('hides fixed navigation while typing and restores it without taking focus', async () => {
    const { viewport, nextFrame, restore } = mockMobileViewport();
    const editor = document.body.appendChild(document.createElement('input'));
    const fixture = TestBed.createComponent(HyTabBar);
    fixture.componentRef.setInput('label', 'Navigation');
    fixture.componentRef.setInput('items', [{ id: 'home', label: 'Home', href: '#home' }]);
    const overlap = () => fixture.nativeElement.style.getPropertyValue('--_hy-keyboard-overlap');
    const hidden = () => fixture.nativeElement.hasAttribute('data-keyboard-hidden');
    try {
      await fixture.whenStable();
      editor.focus();
      viewport.height -= 240;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      expect(overlap()).toBe('');
      expect(hidden()).toBe(false);

      fixture.componentRef.setInput('fixed', true);
      await fixture.whenStable();
      await nextFrame();
      expect(overlap()).toBe('240px');
      await fixture.whenStable();
      expect(hidden()).toBe(true);
      expect(document.activeElement).toBe(editor);

      viewport.offsetTop = 240;
      viewport.dispatchEvent(new Event('scroll'));
      await nextFrame();
      await fixture.whenStable();
      expect(overlap()).toBe('0px');
      expect(hidden()).toBe(true);
      expect(document.activeElement).toBe(editor);

      viewport.offsetTop = 0;
      viewport.height += 240;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      await fixture.whenStable();
      expect(hidden()).toBe(false);
      expect(document.activeElement).toBe(editor);

      viewport.height -= 240;
      viewport.dispatchEvent(new Event('resize'));
      await nextFrame();
      await fixture.whenStable();
      expect(hidden()).toBe(true);

      fixture.componentRef.setInput('fixed', false);
      await fixture.whenStable();
      expect(overlap()).toBe('');
      expect(hidden()).toBe(false);
    } finally {
      fixture.destroy();
      editor.remove();
      restore();
    }
  });
  it('keeps native link semantics and skips disabled destinations with directional keys', async () => {
    const f = TestBed.createComponent(HyTabBar);
    f.componentRef.setInput('label', 'Main navigation');
    f.componentRef.setInput('activeId', 'home');
    f.componentRef.setInput('items', [
      { id: 'home', label: 'Home', href: '#home' },
      { id: 'blocked', label: 'Blocked', href: '#blocked', disabled: true },
      { id: 'chat', label: 'Chat', href: '#chat', badge: 2 },
    ]);
    await f.whenStable();
    const links = f.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>;
    expect(links[0]?.getAttribute('aria-current')).toBe('page');
    expect(links[1]?.hasAttribute('href')).toBe(false);
    links[0]?.focus();
    links[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.activeElement).toBe(links[2]);
    f.nativeElement.style.direction = 'rtl';
    links[2]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.activeElement).toBe(links[0]);
    await expectNoAxeViolations(f.nativeElement);
  });
  it('moves along the reading direction from the middle tab and wraps at the ends', async () => {
    const f = TestBed.createComponent(HyTabBar);
    f.componentRef.setInput('label', 'Main navigation');
    f.componentRef.setInput('items', [
      { id: 'a', label: 'A', href: '#a' },
      { id: 'b', label: 'B', href: '#b' },
      { id: 'c', label: 'C', href: '#c' },
    ]);
    await f.whenStable();
    const links = [...f.nativeElement.querySelectorAll('a')] as HTMLAnchorElement[];
    const press = (from: number, key: string) => {
      links[from]!.focus();
      links[from]!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      return links.indexOf(document.activeElement as HTMLAnchorElement);
    };
    expect([press(1, 'ArrowRight'), press(1, 'ArrowLeft'), press(2, 'ArrowRight')]).toEqual([
      2, 0, 0,
    ]);
    f.nativeElement.setAttribute('dir', 'rtl');
    expect([press(1, 'ArrowRight'), press(1, 'ArrowLeft'), press(2, 'ArrowLeft')]).toEqual([
      0, 2, 0,
    ]);
  });
});

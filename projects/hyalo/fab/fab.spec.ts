import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HyFab } from './fab';
import { expectNoAxeViolations } from '../src/testing/axe';

@Component({
  imports: [HyFab],
  template: `<div [attr.dir]="dir()"><hy-fab label="Create" [actions]="actions" /></div>`,
})
class DirectionHost {
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
  readonly actions = [
    { id: 'a', label: 'First' },
    { id: 'b', label: 'Second' },
    { id: 'c', label: 'Third' },
  ];
}

/** Opens the dial inside a `dir` wrapper, presses `key` on action `from`, and returns the focused action index. */
async function focusAfterArrow(dir: 'ltr' | 'rtl', from: number, key: string): Promise<number> {
  const f = TestBed.createComponent(DirectionHost);
  f.componentInstance.dir.set(dir);
  await f.whenStable();
  const trigger = f.nativeElement.querySelector('hy-fab button') as HTMLButtonElement;
  trigger.focus();
  trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  await f.whenStable();
  const actions = [...f.nativeElement.querySelectorAll('.actions button')] as HTMLButtonElement[];
  actions[from]!.focus();
  actions[from]!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  const index = actions.indexOf(document.activeElement as HTMLButtonElement);
  f.destroy();
  return index;
}
describe('HyFab', () => {
  it('opens with arrows, skips disabled actions, and returns focus after Escape', async () => {
    const f = TestBed.createComponent(HyFab);
    f.componentRef.setInput('label', 'Create');
    f.componentRef.setInput('actions', [
      { id: 'a', label: 'First' },
      { id: 'b', label: 'Unavailable', disabled: true },
      { id: 'c', label: 'Last' },
    ]);
    await f.whenStable();
    const trigger = f.nativeElement.querySelector('button') as HTMLButtonElement;
    trigger.focus();
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await f.whenStable();
    const actions = f.nativeElement.querySelectorAll(
      '.actions button',
    ) as NodeListOf<HTMLButtonElement>;
    expect(document.activeElement).toBe(actions[0]);
    actions[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(document.activeElement).toBe(actions[2]);
    await expectNoAxeViolations(f.nativeElement);
    actions[2]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await f.whenStable();
    expect(f.componentInstance.open()).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });
  it('emits one activation for a single FAB and closes on outside interaction', async () => {
    const f = TestBed.createComponent(HyFab);
    f.componentRef.setInput('label', 'Add');
    const activate = vi.fn();
    f.componentInstance.activated.subscribe(activate);
    await f.whenStable();
    f.nativeElement.querySelector('button').click();
    expect(activate).toHaveBeenCalledTimes(1);
    f.componentRef.setInput('actions', [{ id: 'a', label: 'Add note' }]);
    f.componentInstance.open.set(true);
    await f.whenStable();
    document.body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    await f.whenStable();
    expect(f.componentInstance.open()).toBe(false);
  });
  it('moves focus among actions along the reading direction with left and right arrows', async () => {
    expect(await focusAfterArrow('ltr', 1, 'ArrowRight')).toBe(2);
    expect(await focusAfterArrow('ltr', 1, 'ArrowLeft')).toBe(0);
    expect(await focusAfterArrow('rtl', 1, 'ArrowRight')).toBe(0);
    expect(await focusAfterArrow('rtl', 1, 'ArrowLeft')).toBe(2);
    expect(await focusAfterArrow('rtl', 0, 'ArrowLeft')).toBe(1);
    expect(await focusAfterArrow('rtl', 0, 'ArrowRight')).toBe(2);
  });
});

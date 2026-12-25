import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HyButtonGroup } from './button-group';
import { expectNoAxeViolations } from '../src/testing/axe';

@Component({
  imports: [HyButtonGroup],
  template: `
    <div [attr.dir]="direction()">
      <hy-button-group [label]="label()" [orientation]="orientation()">
        <button type="button" (click)="clicked = 'Save'">Save</button>
        <button type="button" disabled>Delete</button>
        <button type="button" (click)="clicked = 'Cancel'">Cancel</button>
      </hy-button-group>
    </div>
  `,
})
class Host {
  readonly label = signal('Record actions');
  readonly orientation = signal<'horizontal' | 'vertical'>('horizontal');
  readonly direction = signal<'ltr' | 'rtl'>('ltr');
  clicked = '';
}

describe('HyButtonGroup', () => {
  it('exposes a named group and preserves native button semantics', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const group: HTMLElement = fixture.nativeElement.querySelector('hy-button-group');
    expect(group.getAttribute('role')).toBe('group');
    expect(group.getAttribute('aria-label')).toBe('Record actions');
    expect(group.dataset['orientation']).toBe('horizontal');
    const buttons = [...group.querySelectorAll('button')];
    expect(buttons.map((button) => button.textContent?.trim())).toEqual([
      'Save',
      'Delete',
      'Cancel',
    ]);
    expect(buttons[1]!.disabled).toBe(true);
    buttons[0]!.click();
    expect(fixture.componentInstance.clicked).toBe('Save');
    buttons[1]!.click();
    expect(fixture.componentInstance.clicked).toBe('Save');
    buttons[2]!.click();
    expect(fixture.componentInstance.clicked).toBe('Cancel');
    await expectNoAxeViolations(fixture.nativeElement);
  });

  it('updates orientation and label and inherits RTL without changing DOM tab order', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    fixture.componentInstance.orientation.set('vertical');
    fixture.componentInstance.label.set('Actions');
    fixture.componentInstance.direction.set('rtl');
    await fixture.whenStable();
    const group: HTMLElement = fixture.nativeElement.querySelector('hy-button-group');
    expect(group.dataset['orientation']).toBe('vertical');
    expect(group.getAttribute('aria-label')).toBe('Actions');
    expect(group.closest('[dir]')?.getAttribute('dir')).toBe('rtl');
    expect([...group.querySelectorAll('button')].map((button) => button.tabIndex)).toEqual([
      0, 0, 0,
    ]);
    expect(
      [...group.querySelectorAll('button')].map((button) => button.textContent?.trim()),
    ).toEqual(['Save', 'Delete', 'Cancel']);
  });
});

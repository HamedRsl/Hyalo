import { OverlayContainer } from '@angular/cdk/overlay';
import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { HY_MENU, HyMenuTrigger } from './menu';
import { By } from '@angular/platform-browser';
import { expectNoAxeViolations } from '../src/testing/axe';
@Component({
  imports: [HY_MENU],
  template:
    '<button type="button" [hyMenuTriggerFor]="items" [restoreFocus]="restoreFocus() === \'target\' ? fallback : restoreFocus() !== false">Actions</button><button type="button" #fallback>Summary</button><ng-template #items><hy-menu aria-label="Project actions" panelClass="audit-panel" [hasBackdrop]="backdrop()" backdropClass="audit-shade"><button hyMenuItem (triggered)="chosen.set(true)">Open</button><button hyMenuItem disabled>Unavailable</button></hy-menu></ng-template>',
})
class Host {
  readonly chosen = signal(false);
  readonly backdrop = signal(false);
  readonly restoreFocus = signal<boolean | 'target'>(true);
}
describe('HyMenu', () => {
  let fixture: ComponentFixture<Host>;
  let overlay: HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    overlay = TestBed.inject(OverlayContainer).getContainerElement();
  });
  it('opens, closes, and toggles imperatively without stealing focus on close', async () => {
    const trigger = fixture.debugElement.query(By.directive(HyMenuTrigger));
    const controller = trigger.injector.get(HyMenuTrigger);
    // Keep focus on the trigger when exercising the imperative controls.
    (trigger.nativeElement as HTMLButtonElement).focus();
    controller.open();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(controller.isOpen()).toBe(true);
    expect(overlay.querySelector('hy-menu')).not.toBeNull();
    controller.close();
    await fixture.whenStable();
    expect(controller.isOpen()).toBe(false);
    expect(document.activeElement).toBe(trigger.nativeElement);
    controller.toggle();
    await fixture.whenStable();
    expect(controller.isOpen()).toBe(true);
    fixture.destroy();
    expect(overlay.querySelector('hy-menu')).toBeNull();
    controller.open();
    expect(overlay.querySelector('hy-menu')).toBeNull();
  });
  it('updates the backdrop independently of the panel and removes it on close', async () => {
    const trigger = fixture.debugElement.query(By.directive(HyMenuTrigger));
    const controller = trigger.injector.get(HyMenuTrigger);
    // Keep focus on the trigger when exercising the imperative controls.
    (trigger.nativeElement as HTMLButtonElement).focus();
    controller.open();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(overlay.querySelector('hy-menu.audit-panel')).not.toBeNull();
    expect(overlay.querySelector('.audit-shade')).toBeNull();
    fixture.componentInstance.backdrop.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(
      overlay.querySelector('.audit-shade')?.nextElementSibling?.querySelector('hy-menu'),
    ).not.toBeNull();
    fixture.componentInstance.backdrop.set(false);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(overlay.querySelector('.audit-shade')).toBeNull();
    expect(overlay.querySelector('hy-menu.audit-panel')).not.toBeNull();
    fixture.componentInstance.backdrop.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(overlay.querySelector('.audit-shade')).not.toBeNull();
    controller.close();
    await fixture.whenStable();
    expect(overlay.querySelector('.audit-shade')).toBeNull();
  });

  it('supports keyboard activation and restores trigger focus on Escape', async () => {
    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    trigger.click();
    await fixture.whenStable();
    const menu = overlay.querySelector('hy-menu')!;
    await expectNoAxeViolations(menu);
    const item = menu.querySelector('button')!;
    item.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
    await fixture.whenStable();
    expect(fixture.componentInstance.chosen()).toBe(true);
    trigger.click();
    await fixture.whenStable();
    overlay
      .querySelector('hy-menu button')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
    await fixture.whenStable();
    expect(overlay.querySelector('hy-menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it.each(['target', false] as const)('honors projected menu focus policy %s', async (policy) => {
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    fixture.componentInstance.restoreFocus.set(policy);
    fixture.detectChanges();
    await fixture.whenStable();
    const buttons = fixture.nativeElement.querySelectorAll(
      'button',
    ) as NodeListOf<HTMLButtonElement>;
    const trigger = buttons.item(0);
    const fallback = buttons.item(1);
    trigger.click();
    await fixture.whenStable();
    overlay
      .querySelector('hy-menu button')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
    await fixture.whenStable();
    expect(overlay.querySelector('hy-menu')).toBeNull();
    expect(document.activeElement).toBe(policy === 'target' ? fallback : document.body);
  });
});

import { Component, PLATFORM_ID, ViewEncapsulation } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { HyHoverCard } from './hover-card';
import { By } from '@angular/platform-browser';
import { OVERLAY_LOADER } from './load-overlay';
import { expectNoAxeViolations } from '../src/testing/axe';
@Component({
  imports: [HyHoverCard],
  template:
    '<button [hyHoverCard]="card" hoverCardLabel="Details" [hoverCardShowDelay]="10" [hoverCardHideDelay]="20" hoverCardPanelClass="custom-card">Open</button><ng-template #card>Details</ng-template>',
})
class TimingHost {}
@Component({
  imports: [HyHoverCard],
  template:
    '<button type="button" [hyHoverCard]="profile" hoverCardLabel="Profile">Profile</button><ng-template #profile><a href="/profile">View profile</a></ng-template>',
})
class Host {}
const pane = (): HTMLElement | null => document.querySelector('.hy-hover-card-pane');
/** The card is on screen once its code has loaded and it has been positioned. */
const shown = (): Promise<HTMLElement> =>
  vi.waitFor(() => {
    const found = pane();
    expect(found?.childElementCount).toBeGreaterThan(0);
    expect(found?.style.visibility).toBe('');
    return found!;
  });
@Component({
  imports: [HyHoverCard],
  encapsulation: ViewEncapsulation.ShadowDom,
  template:
    '<button type="button" [hyHoverCard]="card" hoverCardLabel="Shadow">Open</button><ng-template #card><a href="/x">Link</a></ng-template>',
})
class ShadowHost {}
describe('HyHoverCard', () => {
  it('honors public show and hide delays, panel classes, and destruction', async () => {
    const fixture = TestBed.createComponent(TimingHost);
    await fixture.whenStable();
    const trigger: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    const card = fixture.debugElement.query(By.directive(HyHoverCard)).injector.get(HyHoverCard);
    vi.useFakeTimers();
    try {
      trigger.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
      vi.advanceTimersByTime(9);
      expect(card.open()).toBe(false);
      vi.advanceTimersByTime(1);
      expect(card.open()).toBe(true);
      await vi.waitFor(() => expect(document.querySelector('.custom-card')).not.toBeNull());
      trigger.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
      vi.advanceTimersByTime(19);
      expect(card.open()).toBe(true);
      vi.advanceTimersByTime(1);
      expect(card.open()).toBe(false);
      fixture.destroy();
      card.show();
      expect(document.querySelector('.custom-card')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((el) => el.remove()));
  it('opens on focus, retains focus until requested, and only Escape closes the card', async () => {
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    trigger.focus();
    const pane = await shown();
    expect(document.activeElement).toBe(trigger);
    await expectNoAxeViolations(pane);
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await fixture.whenStable();
    expect(pane.contains(document.activeElement)).toBe(true);
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }),
    );
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }),
    );
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
    fixture.destroy();
    expect(document.querySelector('.hy-hover-card-pane')).toBeNull();
  });

  it('moves focus into the card from a trigger in a shadow root', async () => {
    const fixture = TestBed.createComponent(ShadowHost);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.shadowRoot.querySelector('button') as HTMLButtonElement;
    trigger.focus();
    const card = await shown();
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(card.contains(document.activeElement)).toBe(true);
    fixture.destroy();
  });

  it('stays closed on the server', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: PLATFORM_ID, useValue: 'server' }] });
    const fixture = TestBed.createComponent(Host);
    const card = fixture.debugElement.query(By.directive(HyHoverCard)).injector.get(HyHoverCard);
    fixture.detectChanges();
    card.show();
    expect(card.open()).toBe(false);
  });

  describe('while its code loads', () => {
    let fixture: ComponentFixture<Host>;
    let trigger: HTMLButtonElement;
    let loads: { arrive: () => void; fail: () => void }[];
    const key = (name: string): boolean =>
      trigger.dispatchEvent(
        new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }),
      );
    const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 20));

    beforeEach(async () => {
      loads = [];
      TestBed.configureTestingModule({
        providers: [
          {
            provide: OVERLAY_LOADER,
            useValue: () =>
              new Promise((resolve, reject) =>
                loads.push({
                  arrive: () => resolve(import('./overlay-kit')),
                  fail: () => reject(new Error('offline')),
                }),
              ),
          },
        ],
      });
      fixture = TestBed.createComponent(Host);
      document.body.appendChild(fixture.nativeElement);
      await fixture.whenStable();
      trigger = fixture.nativeElement.querySelector('button');
    });
    afterEach(() => {
      fixture.destroy();
      fixture.nativeElement.remove();
    });

    it('moves focus into the card when ArrowDown came first', async () => {
      trigger.focus();
      key('ArrowDown');
      expect(document.activeElement).toBe(trigger);
      // Browsers ignore focus() on a hidden element; jsdom does not.
      const visibility: string[] = [];
      const focus = HTMLElement.prototype.focus;
      vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (this: HTMLElement) {
        visibility.push(pane()?.style.visibility ?? 'none');
        focus.call(this);
      });
      loads[0]!.arrive();
      const card = await shown();
      vi.restoreAllMocks();
      expect(visibility).toEqual(['']);
      expect(card.contains(document.activeElement)).toBe(true);
    });

    it('does not open after Escape, and opens once when asked again', async () => {
      trigger.focus();
      key('Escape');
      expect(trigger.matches('[aria-expanded="true"]')).toBe(false);
      loads[0]!.arrive();
      await settle();
      expect(pane()).toBeNull();
      trigger.click();
      trigger.click();
      loads[1]!.arrive();
      await shown();
      expect(document.querySelectorAll('.hy-hover-card-pane')).toHaveLength(1);
    });

    it('does not open for a trigger that is gone', async () => {
      trigger.focus();
      fixture.destroy();
      loads[0]!.arrive();
      await settle();
      expect(pane()).toBeNull();
    });

    it('closes again when the download fails, and the next open works', async () => {
      trigger.click();
      await fixture.whenStable();
      expect(trigger.getAttribute('aria-expanded')).toBe('true');
      loads[0]!.fail();
      await settle();
      expect(trigger.getAttribute('aria-expanded')).toBe('false');
      trigger.click();
      loads[1]!.arrive();
      await shown();
    });

    it('leaves focus alone when it has moved on', async () => {
      const next = document.body.appendChild(document.createElement('button'));
      trigger.focus();
      key('ArrowDown');
      next.focus();
      loads[0]!.arrive();
      await shown();
      expect(document.activeElement).toBe(next);
      next.remove();
    });

    it('opens once after closing and opening again', async () => {
      const card = fixture.debugElement.query(By.directive(HyHoverCard)).injector.get(HyHoverCard);
      card.show();
      card.hide();
      card.show();
      loads.forEach((load) => load.arrive());
      await shown();
      await settle();
      expect(document.querySelectorAll('.hy-hover-card-pane')).toHaveLength(1);
      expect(card.open()).toBe(true);
    });

    it('is dismissed by Escape and by a click elsewhere', async () => {
      const card = fixture.debugElement.query(By.directive(HyHoverCard)).injector.get(HyHoverCard);
      card.show();
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(card.open()).toBe(false);
      card.show();
      trigger.click();
      expect(card.open()).toBe(true);
      document.body.click();
      expect(card.open()).toBe(false);
      loads.forEach((load) => load.arrive());
      await settle();
      expect(pane()).toBeNull();
    });

    it('keeps a newer hover when an older download fails', async () => {
      const card = fixture.debugElement.query(By.directive(HyHoverCard)).injector.get(HyHoverCard);
      card.show();
      card.hide();
      trigger.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
      loads[0]!.fail();
      await vi.waitFor(() => expect(card.open()).toBe(true));
      loads.at(-1)!.arrive();
      await shown();
    });
  });
});

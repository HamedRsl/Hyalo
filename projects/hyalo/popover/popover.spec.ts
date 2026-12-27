import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HyPopover } from './popover';
import { HyTooltip } from './tooltip';

@Component({
  imports: [HyTooltip, HyPopover],
  template: `
    <button type="button" hyTooltip="Copy link" aria-label="Copy">C</button>
    <button type="button" [hyPopover]="panel" popoverLabel="Share">Share</button>
    <ng-template #panel><a href="/x">Copy link</a></ng-template>
  `,
})
class Host {}
@Component({
  imports: [HyTooltip, HyPopover],
  template: `
    <button
      type="button"
      [hyTooltip]="message()"
      [tooltipDisabled]="disabled()"
      [tooltipDelay]="30"
    >
      Tip
    </button>
    <button
      type="button"
      [hyPopover]="content"
      [popoverShowDelay]="30"
      [popoverAutoClose]="autoClose()"
      popoverLabel="Panel"
    >
      Popover
    </button>
    <button type="button" class="outside">Outside</button>
    <ng-template #content><button type="button">Action</button></ng-template>
  `,
})
class DynamicHost {
  readonly message = signal('Dynamic hint');
  readonly disabled = signal(false);
  readonly autoClose = signal(true);
}

/** jsdom answers `:focus-visible` from earlier events, so its result depends on the test order. */
function setFocusVisible(element: Element, visible: boolean): void {
  const matches = element.matches.bind(element);
  vi.spyOn(element, 'matches').mockImplementation((selector) =>
    selector === ':focus-visible' ? visible : matches(selector),
  );
}

const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** Panels open once the overlay code has loaded, so wait for them to appear. */
async function waitFor<T>(find: () => T | null): Promise<T> {
  for (let i = 0; i < 50; i++) {
    const found = find();
    if (found) return found;
    await wait(10);
  }
  throw new Error('Timed out waiting for the panel');
}

describe('HyTooltip', () => {
  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((el) => el.remove()));

  it('describes the trigger for screen readers without showing anything', async () => {
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    const id = button.getAttribute('aria-describedby')!;
    expect(document.getElementById(id)!.textContent).toBe('Copy link');
    expect(document.querySelector('.hy-tooltip')).toBeNull();
  });

  it('cancels a pending tooltip and removes its description when disabled', async () => {
    const fixture = TestBed.createComponent(DynamicHost);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    const tooltip = fixture.debugElement.query(By.directive(HyTooltip)).injector.get(HyTooltip);
    expect(trigger.hasAttribute('aria-describedby')).toBe(true);
    tooltip.show(40);
    fixture.componentInstance.disabled.set(true);
    await fixture.whenStable();
    await wait(100);
    expect(trigger.hasAttribute('aria-describedby')).toBe(false);
    expect(document.querySelector('.hy-tooltip')).toBeNull();
    fixture.componentInstance.disabled.set(false);
    await fixture.whenStable();
    tooltip.show(0);
    const tip = await waitFor(() => document.querySelector<HTMLElement>('.hy-tooltip'));
    fixture.componentInstance.message.set('');
    await fixture.whenStable();
    expect(tip.dataset['state']).toBe('closing');
    fixture.destroy();
  });

  it('keeps focus-triggered content across pointer exit and consumes the first Escape', async () => {
    const fixture = TestBed.createComponent(DynamicHost);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    setFocusVisible(trigger, true);
    trigger.focus();
    const tip = await waitFor(() => document.querySelector<HTMLElement>('.hy-tooltip'));
    trigger.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    await wait(180);
    expect(tip.dataset['state']).not.toBe('closing');
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    trigger.dispatchEvent(escape);
    expect(escape.defaultPrevented).toBe(true);
    expect(tip.dataset['state']).toBe('closing');
    const second = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    trigger.dispatchEvent(second);
    expect(second.defaultPrevented).toBe(false);
    fixture.destroy();
  });
  it('shows on focus and hides on Escape', async () => {
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    button.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    const tip = await waitFor(() => document.querySelector('.hy-tooltip'));
    await fixture.whenStable();
    expect(tip.textContent).toBe('Copy link');
    expect(tip.getAttribute('aria-hidden')).toBe('true');
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(tip.getAttribute('data-state')).toBe('closing');
    // jsdom never fires transitionend, so the exit ends on its timeout.
    await wait(400);
    expect(document.querySelector('.hy-tooltip')).toBeNull();
  });
});

describe('HyPopover', () => {
  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((el) => el.remove()));

  async function setup() {
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelectorAll('button')[1] as HTMLButtonElement;
    return { fixture, trigger };
  }

  it('opens a labelled dialog panel and moves focus into it', async () => {
    const { trigger } = await setup();
    trigger.click();
    const pane = await waitFor(() => document.querySelector<HTMLElement>('.hy-popover'));
    expect(pane.getAttribute('role')).toBe('dialog');
    expect(pane.getAttribute('aria-label')).toBe('Share');
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.getAttribute('aria-controls')).toBe(pane.id);
    // jsdom has no layout, so CDK finds nothing tabbable and the panel itself
    // takes focus. In a browser the link would.
    await waitFor(() => (pane.contains(document.activeElement) ? pane : null));
  });

  it('stays closed when toggled shut before the overlay code arrives', async () => {
    const { fixture, trigger } = await setup();
    trigger.click();
    TestBed.tick(); // runs the effect, which starts loading the overlay
    trigger.click();
    TestBed.tick();
    await fixture.whenStable();
    await wait(100);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.querySelector('.hy-popover')).toBeNull();
  });

  it('does not steal focus after the trigger is left during a delayed opening', async () => {
    const fixture = TestBed.createComponent(DynamicHost);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelectorAll('button')[1] as HTMLButtonElement;
    const outside = fixture.nativeElement.querySelector('.outside') as HTMLButtonElement;
    trigger.focus();
    trigger.click();
    outside.focus();
    await wait(150);
    await fixture.whenStable();
    expect(document.activeElement).toBe(outside);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    fixture.destroy();
  });

  it('opens when the opener is removed or disabled by the same click', async () => {
    const fixture = TestBed.createComponent(DynamicHost);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const popover = fixture.debugElement.query(By.directive(HyPopover)).injector.get(HyPopover);
    const outside = fixture.nativeElement.querySelector('.outside') as HTMLButtonElement;
    const opener = document.createElement('button');
    fixture.nativeElement.append(opener);
    // The way a menu item does it: the item goes away and focus returns to the menu's trigger.
    opener.focus();
    popover.show();
    opener.remove();
    outside.focus();
    const pane = await waitFor(() =>
      document.querySelector<HTMLElement>('.hy-popover[data-state="open"]'),
    );
    await waitFor(() => (pane.contains(document.activeElement) ? pane : null));
    popover.close();
    await waitFor(() => (document.querySelector('.hy-popover') ? null : outside));
    outside.focus();
    popover.show();
    outside.blur();
    await waitFor(() => document.querySelector<HTMLElement>('.hy-popover[data-state="open"]'));
    fixture.destroy();
  });

  it('does not take focus once the user moves on after the opener went away', async () => {
    const fixture = TestBed.createComponent(DynamicHost);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const popover = fixture.debugElement.query(By.directive(HyPopover)).injector.get(HyPopover);
    const outside = fixture.nativeElement.querySelector('.outside') as HTMLButtonElement;
    const opener = document.createElement('button');
    const field = document.createElement('input');
    fixture.nativeElement.append(opener, field);
    opener.focus();
    popover.show();
    opener.remove();
    outside.focus();
    field.focus();
    await wait(150);
    await fixture.whenStable();
    expect(document.activeElement).toBe(field);
    expect(document.querySelector('.hy-popover[data-state="open"]')).toBeNull();
    fixture.destroy();
  });

  it('notices focus moving out of the shadow root that holds the trigger', async () => {
    const fixture = TestBed.createComponent(DynamicHost);
    const shell = document.createElement('div');
    const field = document.createElement('input');
    document.body.append(shell, field);
    shell.attachShadow({ mode: 'open' }).append(fixture.nativeElement);
    await fixture.whenStable();
    const popover = fixture.debugElement.query(By.directive(HyPopover)).injector.get(HyPopover);
    (fixture.nativeElement.querySelector('.outside') as HTMLButtonElement).focus();
    popover.show();
    field.focus();
    await wait(150);
    await fixture.whenStable();
    expect(document.activeElement).toBe(field);
    expect(document.querySelector('.hy-popover[data-state="open"]')).toBeNull();
    fixture.destroy();
    shell.remove();
    field.remove();
  });

  it('closes the tooltip when a click moves focus, even while the mouse stays', async () => {
    const fixture = TestBed.createComponent(DynamicHost);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    trigger.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    trigger.focus();
    const tip = await waitFor(() => document.querySelector<HTMLElement>('.hy-tooltip'));
    (fixture.nativeElement.querySelector('.outside') as HTMLButtonElement).focus();
    expect(tip.dataset['state']).toBe('closing');
    fixture.destroy();
  });

  it('closes the tooltip when the mouse leaves after a click', async () => {
    const fixture = TestBed.createComponent(DynamicHost);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    setFocusVisible(trigger, false);
    trigger.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    trigger.focus();
    const tip = await waitFor(() => document.querySelector<HTMLElement>('.hy-tooltip'));
    trigger.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    await wait(180);
    expect(tip.dataset['state']).toBe('closing');
    fixture.destroy();
  });

  it('keeps focus outside when focus-out dismissal is disabled', async () => {
    const fixture = TestBed.createComponent(DynamicHost);
    document.body.appendChild(fixture.nativeElement);
    fixture.componentInstance.autoClose.set(false);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelectorAll('button')[1] as HTMLButtonElement;
    const outside = fixture.nativeElement.querySelector('.outside') as HTMLButtonElement;
    trigger.focus();
    trigger.click();
    outside.focus();
    await waitFor(() => document.querySelector<HTMLElement>('.hy-popover[data-state="open"]'));
    expect(document.activeElement).toBe(outside);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    fixture.destroy();
  });
  it('closes on Escape and returns focus to the trigger', async () => {
    const { fixture, trigger } = await setup();
    trigger.click();
    await waitFor(() => document.activeElement?.closest('.hy-popover') ?? null);
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
  });

  it('repositions when lazy content resizes and stops observing after dismissal', async () => {
    let resized: ResizeObserverCallback | undefined;
    const observe = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: ResizeObserverCallback) {
          resized = callback;
        }
        observe = observe;
        disconnect = disconnect;
      },
    );
    try {
      const { fixture, trigger } = await setup();
      trigger.click();
      await waitFor(() => document.querySelector('.hy-popover[data-state="open"]'));
      await fixture.whenStable();
      expect(observe).toHaveBeenCalled();
      const directive = fixture.debugElement.query(By.directive(HyPopover)).injector.get(HyPopover);
      const overlay = (directive as unknown as { overlayRef: { updatePosition(): void } })
        .overlayRef;
      const update = vi.spyOn(overlay, 'updatePosition');
      const pane = document.querySelector('.hy-popover');
      pane?.dispatchEvent(new TransitionEvent('transitionend', { propertyName: 'opacity' }));
      expect(update).not.toHaveBeenCalled();
      resized?.([], {} as ResizeObserver);
      await wait(50);
      expect(update).toHaveBeenCalled();
      directive.close();
      await fixture.whenStable();
      expect(disconnect).toHaveBeenCalled();
      update.mockClear();
      resized?.([], {} as ResizeObserver);
      await wait(50);
      expect(update).not.toHaveBeenCalled();
      observe.mockClear();
      trigger.click();
      await fixture.whenStable();
      await wait();
      expect(document.querySelector('.hy-popover')).toBe(pane);
      expect(observe).toHaveBeenCalled();
      update.mockClear();
      resized?.([], {} as ResizeObserver);
      await wait(50);
      expect(update).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

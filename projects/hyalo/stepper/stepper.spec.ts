import { Component, signal } from '@angular/core';
import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { FormControl, Validators } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { HyLocale, provideHyalo } from '@hyalo/angular/core';
import { HY_STEPPER, HyStepper } from './stepper';

@Component({
  imports: [HY_STEPPER],
  template: `<hy-stepper [animationDuration]="200"
    ><hy-step label="Account" [control]="control">Account</hy-step
    ><hy-step label="Confirm">Confirm</hy-step></hy-stepper
  >`,
})
class Host {
  readonly control = new FormControl('', { nonNullable: true, validators: Validators.required });
}

@Component({
  imports: [HY_STEPPER],
  template: `<div [attr.dir]="dir()">
    <hy-stepper [linear]="false"
      ><hy-step label="One" /><hy-step label="Two" /><hy-step label="Three"
    /></hy-stepper>
  </div>`,
})
class DirectionHost {
  readonly dir = signal<'ltr' | 'rtl'>('ltr');
}

/** Focuses step header `from` inside a `dir` wrapper, presses `key`, and returns the focused header index. */
async function headerAfterArrow(dir: 'ltr' | 'rtl', from: number, key: string): Promise<number> {
  const fixture = TestBed.createComponent(DirectionHost);
  fixture.componentInstance.dir.set(dir);
  await fixture.whenStable();
  const headers = [...fixture.nativeElement.querySelectorAll('nav button')] as HTMLButtonElement[];
  headers[from]!.focus();
  headers[from]!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  const index = headers.indexOf(document.activeElement as HTMLButtonElement);
  fixture.destroy();
  return index;
}

describe('stepper header keys', () => {
  it('localizes step numbers and updates them when the locale changes', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa' })] });
    const fixture = TestBed.createComponent(DirectionHost);
    await fixture.whenStable();
    const indicators = [
      ...fixture.nativeElement.querySelectorAll('nav button span'),
    ] as HTMLElement[];
    expect(indicators.map((indicator) => indicator.textContent.trim())).toEqual(['۱', '۲', '۳']);
    TestBed.inject(HyLocale).setLocale('en');
    await fixture.whenStable();
    expect(indicators.map((indicator) => indicator.textContent.trim())).toEqual(['1', '2', '3']);
  });
  it('moves header focus along the reading direction with left and right arrows', async () => {
    expect(await headerAfterArrow('ltr', 1, 'ArrowRight')).toBe(2);
    expect(await headerAfterArrow('ltr', 1, 'ArrowLeft')).toBe(0);
    expect(await headerAfterArrow('rtl', 1, 'ArrowRight')).toBe(0);
    expect(await headerAfterArrow('rtl', 1, 'ArrowLeft')).toBe(2);
  });
});

describe('stepper form gating', () => {
  it('waits for the current animation and discards an interrupted completion', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.control.setValue('ready');
    await fixture.whenStable();
    const stepper = fixture.debugElement.query(By.directive(HyStepper))
      .componentInstance as HyStepper;
    const panels = fixture.nativeElement.querySelectorAll('hy-step') as NodeListOf<HTMLElement>;
    let finishFirst!: () => void;
    let rejectSecond!: (reason: Error) => void;
    const first = new Promise<void>((resolve) => {
      finishFirst = resolve;
    });
    const second = new Promise<void>((_resolve, reject) => {
      rejectSecond = reject;
    });
    const cancel = vi.fn(() => rejectSecond(new Error('canceled')));
    Object.defineProperty(panels[1]!, 'animate', {
      value: vi.fn(() => ({ finished: second, cancel })),
    });
    Object.defineProperty(panels[0]!, 'animate', {
      value: vi.fn(() => ({ finished: first, cancel: vi.fn() })),
    });
    const values: number[] = [];
    stepper.transitionComplete.subscribe((index) => values.push(index));
    stepper.select(1);
    await fixture.whenStable();
    expect(values).toEqual([]);
    stepper.select(0);
    await fixture.whenStable();
    expect(cancel).toHaveBeenCalledOnce();
    expect(values).toEqual([]);
    finishFirst();
    await fixture.whenStable();
    expect(values).toEqual([0]);
  });

  it('reacts to validity and pending changes on the same FormControl instance', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const stepper = fixture.debugElement.query(By.directive(HyStepper))
      .componentInstance as HyStepper;
    stepper.select(1);
    expect(stepper.activeIndex()).toBe(0);
    fixture.componentInstance.control.setValue('valid');
    await fixture.whenStable();
    stepper.select(1);
    expect(stepper.activeIndex()).toBe(1);
    stepper.select(0);
    fixture.componentInstance.control.markAsPending();
    await fixture.whenStable();
    stepper.select(1);
    expect(stepper.activeIndex()).toBe(0);
    fixture.componentInstance.control.updateValueAndValidity();
    await fixture.whenStable();
    stepper.select(1);
    expect(stepper.activeIndex()).toBe(1);
  });
});

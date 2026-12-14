import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { HyField, HyForms } from '@hyalo/angular/field';
import { HyDatePicker } from './date-picker';
import type { HyDate } from './date-adapter';

@Component({
  imports: [HyDatePicker, HyField, HyForms, ReactiveFormsModule],
  template: `
    <hy-field label="Arrival" hint="Use YYYY/MM/DD">
      <hy-date-picker hyForms value="2026-01-12" [formControl]="date" [locale]="locale()" />
    </hy-field>
  `,
})
class DateHost {
  readonly locale = signal('en');
  readonly date = new FormControl<HyDate | null>('2026-02-10', Validators.required);
}

describe('HyDatePicker with classic forms', () => {
  it('discovers the host, propagates changes, disables natively, and resets null without echoing', async () => {
    const fixture = TestBed.createComponent(DateHost);
    await fixture.whenStable();
    const { date } = fixture.componentInstance;
    const field = fixture.nativeElement.querySelector('hy-field') as HTMLElement;
    const input = field.querySelector('input')!;
    const error = field.querySelector('.hy-field__error')!;
    const hint = field.querySelector('.hy-field__hint')!;
    const changes: (HyDate | null)[] = [];
    date.valueChanges.subscribe((change) => changes.push(change));

    expect(input.value).toBe('2026/02/10');
    expect(input.required).toBe(true);
    expect(input.getAttribute('aria-describedby')).toBe(hint.id);

    input.value = '2026/02/11';
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    const picker = fixture.debugElement.query(By.directive(HyDatePicker)).injector.get(HyDatePicker);
    expect(date.value).toBe('2026-02-11');
    expect(picker.value()).toBe('2026-02-11');
    expect(input.value).toBe('2026/02/11');

    fixture.componentInstance.locale.set('fa');
    await fixture.whenStable();
    expect(picker.value()).toBe('2026-02-11');
    expect(input.value).toBe('۲۰۲۶/۰۲/۱۱');

    date.reset(null);
    await fixture.whenStable();
    expect(input.value).toBe('');
    expect(changes).toEqual(['2026-02-11', null]);

    date.markAsTouched();
    await fixture.whenStable();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(error.id);

    date.disable();
    await fixture.whenStable();
    expect(input.disabled).toBe(true);
    expect(field.querySelector('button')?.disabled).toBe(true);
  });

  it('clears invalid draft text when reset writes the same null value', async () => {
    const fixture = TestBed.createComponent(DateHost);
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    const { date } = fixture.componentInstance;

    input.value = 'not a date';
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(date.value).toBeNull();
    expect(input.value).toBe('not a date');
    expect(input.validationMessage).not.toBe('');

    date.reset(null);
    await fixture.whenStable();
    expect(input.value).toBe('');
    expect(fixture.nativeElement.querySelector('.message.error')).toBeNull();
  });
});

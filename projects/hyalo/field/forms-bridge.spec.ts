import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, type ValidationErrors } from '@angular/forms';
import { HyNumberInput } from '@hyalo/angular/number-input';
import { HyForms } from './forms-bridge';
import { HyField } from './field';

@Component({
  imports: [HyField, HyNumberInput, HyForms, ReactiveFormsModule],
  template: `
    <hy-field label="Amount" hint="Whole dollars">
      <hy-number-input hyForms [value]="99" [formControl]="control" />
    </hy-field>
  `,
})
class Host {
  readonly control = new FormControl<number | null>(12);
}

describe('HyForms', () => {
  it('bridges writes, user input, reset, touched and disabled without echoing writes', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('12');
    const values: (number | null)[] = [];
    fixture.componentInstance.control.valueChanges.subscribe(value => values.push(value));
    fixture.componentInstance.control.setValue(25);
    await fixture.whenStable();
    expect(input.value).toBe('25');
    expect(values).toEqual([25]);
    input.value = '30';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(fixture.componentInstance.control.value).toBe(30);
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(fixture.componentInstance.control.touched).toBe(true);
    fixture.componentInstance.control.disable();
    await fixture.whenStable();
    expect(input.disabled).toBe(true);
    fixture.componentInstance.control.enable();
    fixture.componentInstance.control.reset();
    await fixture.whenStable();
    expect(input.value).toBe('');
    expect(input.disabled).toBe(false);
    expect(values).toEqual([25, 30, 30, 30, null]);
  });

  it('reflects touched state and asynchronous errors in the field and accessible input', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const { control } = fixture.componentInstance;
    const field = fixture.nativeElement.querySelector('hy-field') as HTMLElement;
    const input = field.querySelector('input')!;
    const hint = field.querySelector('.hy-field__hint')!;
    const error = field.querySelector('.hy-field__error')!;
    expect(input.getAttribute('aria-describedby')).toBe(hint.id);

    let finish!: (errors: ValidationErrors | null) => void;
    control.setAsyncValidators(() => new Promise(resolve => (finish = resolve)));
    control.setValue(20);
    await fixture.whenStable();
    expect(field.dataset['status']).toBe('pending');
    finish({ unavailable: { message: 'Amount is unavailable' } });
    await fixture.whenStable();
    expect(input.getAttribute('aria-invalid')).toBeNull();
    expect(input.getAttribute('aria-describedby')).toBe(hint.id);

    control.markAsTouched();
    await fixture.whenStable();
    expect(error.textContent).toContain('Amount is unavailable');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(error.id);

    control.clearAsyncValidators();
    control.reset(null);
    await fixture.whenStable();
    expect(input.value).toBe('');
    expect(input.getAttribute('aria-invalid')).toBeNull();
    expect(input.getAttribute('aria-describedby')).toBe(hint.id);
  });
});

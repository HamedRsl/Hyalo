import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
  type ValidationErrors,
} from '@angular/forms';
import { HyNumberInput } from '@hyalo/angular/number-input';
import { HyPassword } from '@hyalo/angular/password';
import { HySelect } from '@hyalo/angular/select';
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

@Component({
  imports: [HySelect, HyForms, ReactiveFormsModule],
  template: `
    <hy-select native hyForms [options]="options" [formControl]="nativeControl" />
    <hy-select hyForms [options]="options" [formControl]="themedControl" />
  `,
})
class SelectHost {
  readonly nativeControl = new FormControl(12, Validators.required);
  readonly themedControl = new FormControl(12, Validators.required);
  readonly options = [
    { value: 12, label: 'Twelve' },
    { key: 'reset', value: null, label: 'Reset selection' },
  ];
}

@Component({
  imports: [HyField, HyNumberInput, HySelect, HyPassword, HyForms, ReactiveFormsModule],
  template: `
    <form [formGroup]="form">
      <hy-field label="Amount">
        <hy-number-input hyForms formControlName="amount" [errors]="amountErrors" />
      </hy-field>
      <hy-field label="Size">
        <hy-select
          native
          hyForms
          formControlName="size"
          [options]="options"
          [errors]="sizeErrors"
        />
      </hy-field>
      <hy-field label="Password">
        <hy-password hyForms formControlName="password" />
      </hy-field>
    </form>
  `,
})
class NamedHost {
  readonly form = new FormGroup({
    amount: new FormControl<number | null>(null, Validators.required),
    size: new FormControl<number | null>(null, Validators.required),
    password: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });
  readonly options = [{ value: 12, label: 'Twelve' }];
  readonly amountErrors = [{ kind: 'required', message: 'Enter the amount' }];
  readonly sizeErrors = [{ kind: 'required', message: 'Choose a size' }];

  constructor() {
    this.form.markAllAsTouched();
  }
}

describe('HyForms', () => {
  it('initializes named controls in a FormGroup without an expression change or raw validation keys', async () => {
    const fixture = TestBed.createComponent(NamedHost);
    expect(() => fixture.detectChanges()).not.toThrow();
    await fixture.whenStable();
    expect(() => fixture.checkNoChanges()).not.toThrow();

    const [amount, size, password] = Array.from(
      fixture.nativeElement.querySelectorAll('hy-field'),
    ) as HTMLElement[];
    expect(amount?.querySelector('.hy-field__error')?.textContent?.trim()).toBe('Enter the amount');
    expect(amount?.querySelector('input')?.getAttribute('aria-invalid')).toBe('true');
    expect(amount?.querySelector('input')?.required).toBe(true);
    expect(password?.querySelector('input')?.required).toBe(true);
    expect(password?.querySelector('input')?.getAttribute('aria-invalid')).toBe('true');
    expect(size?.querySelector('.hy-field__error')?.textContent?.trim()).toBe('Choose a size');
    expect(size?.querySelector('select')?.required).toBe(true);
    expect(size?.querySelector('select')?.getAttribute('aria-invalid')).toBe('true');
  });

  it('applies classic required state to native and themed selects', async () => {
    const fixture = TestBed.createComponent(SelectHost);
    await fixture.whenStable();
    const native: HTMLSelectElement = fixture.nativeElement.querySelector('hy-select select');
    const trigger: HTMLButtonElement = fixture.nativeElement.querySelector(
      'hy-select + hy-select button.hy-select__trigger',
    );

    expect(native.required).toBe(true);
    expect(native.options[0]?.disabled).toBe(true);
    expect(native.options[2]?.disabled).toBe(true);
    expect(trigger.getAttribute('aria-required')).toBe('true');

    fixture.componentInstance.nativeControl.clearValidators();
    fixture.componentInstance.nativeControl.updateValueAndValidity();
    await fixture.whenStable();

    expect(native.required).toBe(false);
    expect(native.options[0]?.disabled).toBe(false);
    expect(native.options[2]?.disabled).toBe(false);
  });

  it('refreshes validation feedback after a silent reset and view check', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const { control } = fixture.componentInstance;
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');

    control.setErrors({ unavailable: true });
    control.markAsTouched();
    await fixture.whenStable();
    expect(input.getAttribute('aria-invalid')).toBe('true');

    control.reset(null, { emitEvent: false });
    fixture.detectChanges();
    await fixture.whenStable();
    expect(input.getAttribute('aria-invalid')).toBeNull();
  });

  it('bridges writes, user input, reset, touched and disabled without echoing writes', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('12');
    const values: (number | null)[] = [];
    fixture.componentInstance.control.valueChanges.subscribe((value) => values.push(value));
    fixture.componentInstance.control.setValue(25);
    await fixture.whenStable();
    expect(input.value).toBe('25');
    expect(values).toEqual([25]);
    input.value = '30';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    const numberInput = fixture.debugElement
      .query(By.directive(HyNumberInput))
      .injector.get(HyNumberInput);
    expect(fixture.componentInstance.control.value).toBe(30);
    expect(numberInput.value()).toBe(30);
    expect(input.value).toBe('30');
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
    control.setAsyncValidators(() => new Promise((resolve) => (finish = resolve)));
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

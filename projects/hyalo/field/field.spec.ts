import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormField, email, form, required } from '@angular/forms/signals';
import {
  FormControl,
  ReactiveFormsModule,
  Validators,
  type ValidationErrors,
} from '@angular/forms';
import { expectNoAxeViolations } from '../src/testing/axe';
import { HY_TEXT_FIELD } from './field';

@Component({
  imports: [HY_TEXT_FIELD, FormField],
  template: `
    <hy-field label="Email" hint="Only for the receipt">
      <span hyPrefix>@</span>
      <input hyInput type="email" [formField]="f.email" />
    </hy-field>
    <hy-field label="Notes" [error]="serverError()">
      <textarea hyInput></textarea>
    </hy-field>
  `,
})
class Host {
  readonly model = signal({ email: '' });
  readonly f = form(this.model, (p) => {
    required(p.email, { message: 'Enter your email' });
    email(p.email, { message: 'That does not look like an email' });
  });
  readonly serverError = signal<string | undefined>(undefined);
}

@Component({
  imports: [HY_TEXT_FIELD, ReactiveFormsModule],
  template: '<hy-field label="Name"><input hyInput [formControl]="control()" /></hy-field>',
})
class ReactiveHost {
  readonly control = signal(
    new FormControl('', { nonNullable: true, validators: Validators.required }),
  );
}

@Component({
  imports: [HY_TEXT_FIELD, ReactiveFormsModule],
  template: '<hy-field label="Username"><input hyInput [formControl]="control" /></hy-field>',
})
class AsyncHost {
  check: (errors: ValidationErrors | null) => void = () => undefined;
  lastCheck?: Promise<ValidationErrors | null>;
  readonly control = new FormControl('ada', {
    nonNullable: true,
    asyncValidators: () => (this.lastCheck = new Promise((resolve) => (this.check = resolve))),
  });
}

describe('HyField', () => {
  async function setup() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const [emailField, notesField] = [...el.querySelectorAll<HTMLElement>('hy-field')];
    return { fixture, el, emailField: emailField!, notesField: notesField! };
  }

  it('links the label and the hint to the input', async () => {
    const { emailField } = await setup();
    const input = emailField.querySelector('input')!;
    const label = emailField.querySelector('label')!;
    expect(label.htmlFor).toBe(input.id);
    expect(input.getAttribute('aria-describedby')).toBe(
      emailField.querySelector('.hy-field__hint')!.id,
    );
  });

  it('marks required fields from the form schema', async () => {
    const { emailField } = await setup();
    expect(emailField.querySelector('.hy-field__required')).not.toBeNull();
    expect(emailField.querySelector('input')!.required).toBe(true);
  });

  it('shows the form error once the field is touched', async () => {
    const { fixture, emailField } = await setup();
    const input = emailField.querySelector('input')!;
    expect(emailField.querySelector('.hy-field__error')!.textContent!.trim()).toBe('');
    input.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(emailField.querySelector('.hy-field__error')!.textContent!.trim()).toBe(
      'Enter your email',
    );
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(
      emailField.querySelector('.hy-field__error')!.id,
    );
  });

  it('keeps the empty error region as a live region out of flow in a valid field', async () => {
    const { emailField, notesField } = await setup();
    // Dynamic subscript mode, with and without a hint: the empty region must not
    // become a flex item, or it adds a full field gap under a valid field.
    for (const field of [emailField, notesField]) {
      expect(field.getAttribute('data-subscript')).toBe('dynamic');
      const error = field.querySelector<HTMLElement>('.hy-field__error')!;
      expect(error.getAttribute('aria-live')).toBe('polite');
      const style = getComputedStyle(error);
      expect([
        style.display,
        style.position,
        style.inlineSize,
        style.blockSize,
        style.margin,
        style.overflow,
        style.clipPath,
        style.opacity,
        style.translate,
      ]).toEqual([
        'block',
        'absolute',
        '1px',
        '1px',
        '-1px',
        'hidden',
        'inset(50%)',
        '0',
        '0 calc(-0.25rem * var(--hy-move))',
      ]);
    }
    expect(getComputedStyle(emailField.querySelector('.hy-field__hint')!).position).not.toBe(
      'absolute',
    );
  });

  it('brings the same live region back into flow when an error shows', async () => {
    const { fixture, notesField } = await setup();
    const error = notesField.querySelector<HTMLElement>('.hy-field__error')!;
    fixture.componentInstance.serverError.set('Too long');
    await fixture.whenStable();
    expect(notesField.querySelector('.hy-field__error')).toBe(error);
    expect(error.textContent!.trim()).toBe('Too long');
    const style = getComputedStyle(error);
    expect([style.display, style.position, style.clipPath, style.opacity]).toEqual([
      'block',
      'static',
      'none',
      '1',
    ]);
    fixture.componentInstance.serverError.set(undefined);
    await fixture.whenStable();
    expect(getComputedStyle(error).position).toBe('absolute');
  });

  it('shows an explicit error without a form', async () => {
    const { fixture, notesField } = await setup();
    fixture.componentInstance.serverError.set('Too long');
    await fixture.whenStable();
    expect(notesField.dataset['invalid']).toBe('true');
    expect(notesField.querySelector('textarea')!.getAttribute('aria-invalid')).toBe('true');
  });

  it('tracks reactive control validity and replacement without using the Signal Forms bridge', async () => {
    const fixture = TestBed.createComponent(ReactiveHost);
    await fixture.whenStable();
    const first = fixture.componentInstance.control();
    first.markAsTouched();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('input').getAttribute('aria-invalid')).toBe('true');
    first.setValue('Hamed');
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('input').getAttribute('aria-invalid')).toBeNull();
    const replacement = new FormControl('', { nonNullable: true, validators: Validators.required });
    replacement.markAsTouched();
    fixture.componentInstance.control.set(replacement);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('input').getAttribute('aria-invalid')).toBe('true');
    replacement.setValue('Hyalo');
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('input').getAttribute('aria-invalid')).toBeNull();
    fixture.destroy();
    expect(() => replacement.setValue('After destroy')).not.toThrow();
  });

  it('announces validation changes at once without disturbing the focused input', async () => {
    const { fixture, emailField, notesField } = await setup();
    const input = emailField.querySelector('input')!;
    const error = emailField.querySelector('.hy-field__error')!;
    input.focus();
    input.dispatchEvent(new Event('blur'));
    for (const value of ['ada', 'ada@example.com', 'ada', 'ada@example.com', 'ad']) {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await fixture.whenStable();
      const invalid = !value.includes('@');
      expect(error.textContent!.trim()).toBe(invalid ? 'That does not look like an email' : '');
      expect(input.getAttribute('aria-invalid')).toBe(invalid ? 'true' : null);
      expect(input.getAttribute('aria-describedby')).toBe(
        invalid ? error.id : emailField.querySelector('.hy-field__hint')!.id,
      );
      expect(emailField.querySelector('input')).toBe(input);
      expect(document.activeElement).toBe(input);
    }

    const notes = notesField.querySelector('textarea')!;
    notes.value = 'A long note';
    notes.focus();
    notes.setSelectionRange(2, 6);
    for (const message of ['Too long', undefined, 'Too long']) {
      fixture.componentInstance.serverError.set(message);
      await fixture.whenStable();
      expect(notesField.querySelector('.hy-field__error')!.textContent!.trim()).toBe(message ?? '');
      expect(document.activeElement).toBe(notes);
      expect([notes.selectionStart, notes.selectionEnd]).toEqual([2, 6]);
    }
  });

  it('shows an async error once it resolves and keeps focus in the input', async () => {
    const fixture = TestBed.createComponent(AsyncHost);
    await fixture.whenStable();
    const field: HTMLElement = fixture.nativeElement.querySelector('hy-field');
    const input = field.querySelector('input')!;
    input.focus();
    fixture.componentInstance.control.markAsTouched();
    fixture.componentInstance.control.setValue('hamed');
    await fixture.whenStable();
    expect(field.getAttribute('data-status')).toBe('pending');
    expect(field.querySelector('.hy-field__error')!.textContent!.trim()).toBe('');
    fixture.componentInstance.check({ taken: { message: 'That name is taken' } });
    await fixture.componentInstance.lastCheck;
    await fixture.whenStable();
    expect(field.querySelector('.hy-field__error')!.textContent!.trim()).toBe('That name is taken');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(input);
  });

  it('has no axe violations', async () => {
    const { el } = await setup();
    await expectNoAxeViolations(el);
  });
});

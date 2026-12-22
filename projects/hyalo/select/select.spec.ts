import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormField, form, required } from '@angular/forms/signals';
import { expectNoAxeViolations } from '../src/testing/axe';
import { HY_TEXT_FIELD } from '@hyalo/angular/field';

import { HyFidelity } from '@hyalo/angular/core';
import { provideHyalo } from '@hyalo/angular/core';

import { HySelect } from './select';

@Component({
  imports: [HY_TEXT_FIELD, HySelect, FormField],
  template: `
    <hy-field label="Strap">
      <hy-select
        [options]="straps"
        [formField]="f.strap"
        [nativeOnLowFidelity]="nativeOnLowFidelity()"
        placeholder="Choose a strap"
      />
    </hy-field>
  `,
})
class Host {
  readonly nativeOnLowFidelity = signal(false);
  readonly model = signal<{ strap: string | null }>({ strap: null });
  readonly f = form(this.model, (p) => required(p.strap, { message: 'Pick a strap' }));
  readonly straps = [
    { value: 'leather', label: 'Leather' },
    { value: 'steel', label: 'Steel' },
    { value: 'rubber', label: 'Rubber', disabled: true },
  ];
}

@Component({
  imports: [HySelect, FormField],
  template:
    '<hy-select native [options]="options" [formField]="f.selection" placeholder="Choose" />',
})
class NullableHost {
  readonly model = signal({ selection: null as number | boolean | string | null });
  readonly f = form(this.model);
  readonly control = viewChild.required(HySelect);
  readonly options = [
    { value: 0, label: 'Zero' },
    { value: false, label: 'False' },
    { value: '', label: 'Empty string' },
  ];
}

@Component({
  imports: [HY_TEXT_FIELD, HySelect],
  template: `
    <hy-field label="Material" floatLabel="auto">
      <hy-select [options]="materials" [(value)]="material" />
    </hy-field>
  `,
})
class FloatingHost {
  readonly material = signal<string | null>(null);
  readonly materials = [
    { value: 'steel', label: 'Steel' },
    { value: 'oak', label: 'Oak' },
  ];
}

describe('HySelect', () => {
  it('keeps a nullable Signal Forms field registered after clear and reset', async () => {
    const fixture = TestBed.createComponent(NullableHost);
    await fixture.whenStable();
    const host = fixture.componentInstance;
    const control = host.control();
    const native = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
    expect(host.f.selection().value()).toBeNull();
    expect(native.selectedIndex).toBe(0);
    for (const [index, value] of [0, false, ''].entries()) {
      native.selectedIndex = index + 1;
      native.dispatchEvent(new Event('change', { bubbles: true }));
      await fixture.whenStable();
      expect(host.f.selection().value()).toBe(value);
      control.clear();
      await fixture.whenStable();
      expect(host.f.selection().value()).toBeNull();
      expect(native.selectedIndex).toBe(0);
    }
    host.f.selection().reset(0);
    await fixture.whenStable();
    expect(control.value()).toBe(0);
    host.f.selection().reset(null);
    await fixture.whenStable();
    expect(control.value()).toBeNull();
  });

  afterEach(() =>
    document.querySelectorAll('.cdk-overlay-container').forEach((el) => (el.innerHTML = '')),
  );

  async function setup() {
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    const trigger = el.querySelector<HTMLButtonElement>('[role="combobox"]')!;
    return { fixture, el, trigger };
  }

  const key = (target: Element, k: string) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));

  it('renders a labelled combobox trigger', async () => {
    const { el, trigger } = await setup();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.textContent).toContain('Choose a strap');
    const labelId = el.querySelector('label')!.id;
    expect(trigger.getAttribute('aria-labelledby')).toContain(labelId);
  });

  it('settles on the themed control before whenStable resolves', async () => {
    const fixture = TestBed.createComponent(Host);
    // Test harnesses render synchronously first, then wait for stability.
    fixture.detectChanges();
    await fixture.whenStable();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('hy-select')!.hasAttribute('data-native')).toBe(false);
    expect(el.querySelector<HTMLElement>('[role="combobox"]')!.hidden).toBe(false);
  });

  it('opens with the keyboard and picks an option', async () => {
    const { fixture, trigger } = await setup();
    trigger.focus();
    key(trigger, 'ArrowDown');
    await fixture.whenStable();

    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const options = document.querySelectorAll<HTMLElement>('[role="option"]');
    expect(options.length).toBe(3);
    options[1]!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.model().strap).toBe('steel');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.textContent).toContain('Steel');
  });

  it('floats an auto hy-field label while a value is chosen', async () => {
    const fixture = TestBed.createComponent(FloatingHost);
    await fixture.whenStable();
    const field = (fixture.nativeElement as HTMLElement).querySelector('hy-field')!;
    const select = (fixture.nativeElement as HTMLElement).querySelector('hy-select')!;
    expect(field.hasAttribute('data-filled')).toBe(false);
    expect(select.hasAttribute('data-empty')).toBe(true);

    fixture.componentInstance.material.set('steel');
    await fixture.whenStable();
    expect(field.hasAttribute('data-filled')).toBe(true);
    expect(select.hasAttribute('data-empty')).toBe(false);

    fixture.componentInstance.material.set(null);
    await fixture.whenStable();
    expect(field.hasAttribute('data-filled')).toBe(false);
    expect(select.hasAttribute('data-empty')).toBe(true);
  });

  it('shows the form error after blur', async () => {
    const { fixture, el, trigger } = await setup();
    trigger.dispatchEvent(new FocusEvent('blur'));
    await fixture.whenStable();
    expect(el.querySelector('.hy-field__error')!.textContent!.trim()).toBe('Pick a strap');
    expect(trigger.getAttribute('aria-invalid')).toBe('true');
  });

  it('keeps the themed control on the low tier unless the native fallback is enabled', async () => {
    const { fixture, el } = await setup();
    TestBed.inject(HyFidelity).setTier('low');
    await fixture.whenStable();
    const select = el.querySelector('select')!;
    expect(select.hidden).toBe(true);
    fixture.componentInstance.nativeOnLowFidelity.set(true);
    await fixture.whenStable();
    expect(select).not.toBeNull();
    expect(el.querySelector('label')!.htmlFor).toBe(select.id);
    select.value = [...select.options].find(
      (option) => option.textContent?.trim() === 'Leather',
    )!.value;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(fixture.componentInstance.model().strap).toBe('leather');
    select.value = [...select.options].find(
      (option) => option.textContent?.trim() === 'Rubber',
    )!.value;
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(fixture.componentInstance.model().strap).toBe('leather');
  });

  it('has no axe violations', async () => {
    const { el } = await setup();
    await expectNoAxeViolations(el);
  });
});

describe('HySelect localization', () => {
  it('shows the Persian placeholder for the fa locale and keeps an explicit one', async () => {
    const fixture = TestBed.createComponent(HySelect<string>);
    fixture.componentRef.setInput('options', [{ value: 'a', label: 'الف' }]);
    fixture.componentRef.setInput('locale', 'fa');
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('انتخاب کنید');
    fixture.componentRef.setInput('placeholder', 'یک مورد');
    await fixture.whenStable();
    expect(element.textContent).toContain('یک مورد');
    expect(element.textContent).not.toContain('انتخاب کنید');
  });

  it('falls back to English for a blank configured locale', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: '' })] });
    const fixture = TestBed.createComponent(HySelect<string>);
    fixture.componentRef.setInput('options', [{ value: 'a', label: 'A' }]);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Select');
  });
});

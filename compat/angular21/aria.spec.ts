import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormField, form, required } from '@angular/forms/signals';
import { HySelect } from '@hyalo/angular/select';
import { expect, it } from 'vitest';

@Component({
  imports: [FormField, HySelect],
  template: '<hy-select [options]="options()" [formField]="fields.size" />',
})
class Host {
  readonly options = signal(['Small', 'Medium', 'Large'].map((label) => ({ value: label, label })));
  readonly fields = form(signal({ size: null as string | null }), (path) => required(path.size));
}

async function open() {
  const fixture = TestBed.createComponent(Host);
  document.body.append(fixture.nativeElement);
  await fixture.whenStable();
  const trigger = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
    '.hy-select__trigger',
  )!;
  const press = async (key: string) => {
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
  };
  const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];
  const active = () =>
    options().find((option) => option.id === trigger.getAttribute('aria-activedescendant'));
  trigger.focus();
  await press('ArrowDown');
  return {
    fixture,
    trigger,
    press,
    options,
    active,
    value: () => fixture.componentInstance.fields.size().value(),
  };
}

it('keeps focus on the trigger while keys move through the options', async () => {
  const { trigger, press, active } = await open();
  await press('ArrowDown');
  expect(active()?.textContent.trim()).toBe('Medium');
  expect(document.activeElement).toBe(trigger);
});

it('keeps the active option when the options change', async () => {
  const { fixture, press, active } = await open();
  await press('ArrowDown');
  fixture.componentInstance.options.update((options) => [...options, { value: 'XL', label: 'XL' }]);
  await fixture.whenStable();
  expect(active()?.textContent.trim()).toBe('Medium');
});

it('moves to the first option when the active option is removed', async () => {
  const { fixture, trigger, press, active, value } = await open();
  await press('ArrowDown');
  fixture.componentInstance.options.set(['Red', 'Green'].map((label) => ({ value: label, label })));
  await fixture.whenStable();
  expect(active()?.textContent.trim()).toBe('Red');
  expect(document.activeElement).toBe(trigger);
  await press('Enter');
  expect(value()).toBe('Red');
});

it('selects an option from a click on an SVG inside it', async () => {
  const { fixture, options, value } = await open();
  const icon = options()[1]!.querySelector('svg')!;
  icon.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await fixture.whenStable();
  expect(value()).toBe('Medium');
});

it('lets option content handle a press', async () => {
  const { options } = await open();
  let presses = 0;
  const content = options()[1]!.firstElementChild!;
  content.addEventListener('pointerdown', () => presses++);
  content.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  expect(presses).toBe(1);
});

it('selects on click, not when a press starts', async () => {
  const { fixture, options, value } = await open();
  options()[1]!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  await fixture.whenStable();
  expect(value()).toBeNull();
  options()[1]!.click();
  await fixture.whenStable();
  expect(value()).toBe('Medium');
});

it('marks the Signal Forms field as touched after blur', async () => {
  const { fixture, trigger } = await open();
  const field = fixture.componentInstance.fields.size;
  expect(field().touched()).toBe(false);
  trigger.blur();
  await fixture.whenStable();
  expect(field().touched()).toBe(true);
});

import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { HyLocale, provideHyalo } from '@hyalo/angular/core';
import { HyNumberInput } from './number-input';

const render = async (inputs: Record<string, unknown>) => {
  const fixture = TestBed.createComponent(HyNumberInput);
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  const buttons = [...root.querySelectorAll('button')].map((button) =>
    button.getAttribute('aria-label'),
  );
  return { fixture, root, buttons, input: root.querySelector('input')! };
};
const type = async (
  fixture: { whenStable(): Promise<unknown> },
  input: HTMLInputElement,
  text: string,
) => {
  input.value = text;
  input.dispatchEvent(new Event('input'));
  await fixture.whenStable();
};

describe('number input localization', () => {
  it('keeps the English text and number format by default', async () => {
    const { fixture, root, buttons, input } = await render({ value: 1234.5 });
    expect(buttons).toEqual(['Decrease value', 'Increase value']);
    expect(input.value).toBe('1,234.5');
    await type(fixture, input, 'abc');
    expect(root.querySelector('.message')?.textContent).toBe(
      'Enter a valid number within the allowed range.',
    );
  });

  it('localizes the text under a fa Hyalo locale and keeps the English number format', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa' })] });
    const { fixture, root, buttons, input } = await render({
      value: 1234.5,
      labels: { increase: 'بیشتر' },
    });
    expect(buttons).toEqual(['کاهش مقدار', 'بیشتر']);
    expect(input.value).toBe('1,234.5');
    await type(fixture, input, 'abc');
    expect(root.querySelector('.message')?.textContent).toBe(
      'یک عدد معتبر در بازهٔ مجاز وارد کنید.',
    );
    fixture.componentRef.setInput('validationMessage', 'عدد نیست');
    await fixture.whenStable();
    expect(root.querySelector('.message')?.textContent).toBe('عدد نیست');
  });

  it('uses an explicit locale for both numbers and text', async () => {
    const { buttons, input } = await render({ value: 1234.5, locale: 'fa-IR' });
    expect(buttons).toEqual(['کاهش مقدار', 'افزایش مقدار']);
    expect(input.value).toBe((1234.5).toLocaleString('fa-IR'));
  });

  it.each(['', 'not a locale!'])('falls back to English for the locale %j', async (locale) => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale })] });
    const { fixture, buttons, input } = await render({ value: 12, locale });
    expect(buttons).toEqual(['Decrease value', 'Increase value']);
    expect(input.value).toBe('12');
    await type(fixture, input, '15');
    expect(fixture.componentInstance.value()).toBe(15);
  });

  it('follows a locale change after it is shown', async () => {
    const { fixture, root } = await render({ value: 1234.5 });
    TestBed.inject(HyLocale).setLocale('fa');
    await fixture.whenStable();
    expect(
      [...root.querySelectorAll('button')].map((button) => button.getAttribute('aria-label')),
    ).toEqual(['کاهش مقدار', 'افزایش مقدار']);
    expect(root.querySelector('input')!.value).toBe('1,234.5');
  });

  it('keeps the built-in names when the labels object is missing', async () => {
    const { fixture, root } = await render({});
    fixture.componentRef.setInput('labels', undefined);
    await fixture.whenStable();
    expect(
      [...root.querySelectorAll('button')].map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Decrease value', 'Increase value']);
  });

  it('keeps the built-in name for a label that is undefined', async () => {
    const { buttons } = await render({ labels: { decrease: undefined } });
    expect(buttons).toEqual(['Decrease value', 'Increase value']);
  });
});

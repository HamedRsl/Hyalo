import { TestBed } from '@angular/core/testing';
import { expectNoAxeViolations } from '../../../../hyalo/src/testing/axe';
import { DocsTokenEditor, parseHexColor } from './token-editor';

describe('DocsTokenEditor hex input', () => {
  it('parses 6-digit, hashless, and 3-digit shorthand hex codes', () => {
    expect(parseHexColor('#3a4cd0')).toBe('#3a4cd0');
    expect(parseHexColor('3a4cd0')).toBe('#3a4cd0');
    expect(parseHexColor(' #3A4CD0 ')).toBe('#3a4cd0');
    expect(parseHexColor('#abc')).toBe('#aabbcc');
    expect(parseHexColor('abc')).toBe('#aabbcc');
    expect(parseHexColor('#12')).toBeNull();
    expect(parseHexColor('zzzzzz')).toBeNull();
    expect(parseHexColor('')).toBeNull();
  });

  it('updates primary colour, contrast ratios, and CSS when typing valid hex values', async () => {
    const fixture = TestBed.createComponent(DocsTokenEditor);
    await fixture.whenStable();

    const input = fixture.nativeElement.querySelector('#token-primary-hex') as HTMLInputElement;
    const colorPicker = fixture.nativeElement.querySelector(
      'input[type="color"]',
    ) as HTMLInputElement;

    input.value = '112233';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(colorPicker.value).toBe('#112233');
    expect(input.getAttribute('aria-invalid')).toBeNull();
    expect(fixture.nativeElement.querySelector('.css pre').textContent).toContain(
      '--hy-primary: light-dark(#112233,',
    );

    input.value = '#abc';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(colorPicker.value).toBe('#aabbcc');
    expect(fixture.nativeElement.querySelector('.css pre').textContent).toContain(
      '--hy-primary: light-dark(#aabbcc,',
    );
    expect(fixture.nativeElement.querySelector('.control__hint').textContent).toContain(
      'Below 4.5:1',
    );

    input.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    expect(input.value).toBe('#aabbcc');

    await expectNoAxeViolations(fixture.nativeElement);
  });

  it('shows an inline validation hint and preserves the last valid primary colour on invalid input', async () => {
    const fixture = TestBed.createComponent(DocsTokenEditor);
    await fixture.whenStable();

    const input = fixture.nativeElement.querySelector('#token-primary-hex') as HTMLInputElement;
    const colorPicker = fixture.nativeElement.querySelector(
      'input[type="color"]',
    ) as HTMLInputElement;

    input.value = '#123456';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(colorPicker.value).toBe('#123456');

    input.value = 'not-a-hex';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(fixture.nativeElement.querySelector('#token-primary-error')?.textContent).toContain(
      '3- or 6-digit hex',
    );
    expect(colorPicker.value).toBe('#123456');
  });

  it('accepts valid and invalid hex inputs for the secondary colour and resets cleanly', async () => {
    const fixture = TestBed.createComponent(DocsTokenEditor);
    await fixture.whenStable();

    const toggle = fixture.nativeElement.querySelector(
      'hy-switch [role="switch"], hy-switch button, hy-switch input',
    ) as HTMLElement;
    toggle.click();
    await fixture.whenStable();

    const secondaryInput = fixture.nativeElement.querySelector(
      '#token-secondary-hex',
    ) as HTMLInputElement;
    expect(secondaryInput).not.toBeNull();

    secondaryInput.value = '0f766e';
    secondaryInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('.css pre').textContent).toContain(
      '--hy-secondary: light-dark(#0f766e,',
    );

    secondaryInput.value = '#12';
    secondaryInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(secondaryInput.getAttribute('aria-invalid')).toBe('true');
    expect(fixture.nativeElement.querySelector('#token-secondary-error')).not.toBeNull();

    const resetButton = Array.from(
      fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>,
    ).find((b) => b.textContent?.trim() === 'Reset')!;
    resetButton.click();
    await fixture.whenStable();

    const primaryInput = fixture.nativeElement.querySelector(
      '#token-primary-hex',
    ) as HTMLInputElement;
    expect(primaryInput.value).toBe('#3a4cd0');
    expect(fixture.nativeElement.querySelector('#token-secondary-hex')).toBeNull();
  });
});

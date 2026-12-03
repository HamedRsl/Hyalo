import { TestBed } from '@angular/core/testing';
import { HyLocale, provideHyalo } from '@hyalo/angular/core';
import { describe, expect, it } from 'vitest';
import { HyOtp } from './otp';

describe('HyOtp localization', () => {
  it('localizes slot descriptions and allows a custom callback', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa' })] });
    const fixture = TestBed.createComponent(HyOtp);
    fixture.componentRef.setInput('inputMode', 'per-character');
    fixture.componentRef.setInput('length', 4);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const first = element.querySelector('input');
    expect(first?.getAttribute('aria-label')).toBe('نویسهٔ ۱ از ۴');
    expect(element.querySelector('.message')?.textContent).toContain('۴ رقم');
    TestBed.inject(HyLocale).setLocale('en');
    await fixture.whenStable();
    expect(first?.getAttribute('aria-label')).toBe('Character 1 of 4');
    fixture.componentRef.setInput('cellLabel', (position: number, count: number) => `Code ${position}/${count}`);
    await fixture.whenStable();
    expect(first?.getAttribute('aria-label')).toBe('Code 1/4');
  });
});

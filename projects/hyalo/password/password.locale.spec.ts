import { TestBed } from '@angular/core/testing';
import { provideHyalo } from '@hyalo/angular/core';
import { describe, expect, it } from 'vitest';
import { HyPassword } from './password';

describe('HyPassword localization', () => {
  it('localizes visibility and strength messages while allowing explicit text', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa' })] });
    const fixture = TestBed.createComponent(HyPassword);
    fixture.componentRef.setInput('label', 'رمز عبور');
    fixture.componentRef.setInput('hideLabel', 'مخفی شود');
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    const toggle = element.querySelector('button');
    expect(toggle?.getAttribute('aria-label')).toBe('نمایش رمز عبور');
    expect(element.querySelector('[role="status"]')?.textContent).toContain('رمز عبور وارد نشده است');
    toggle?.click();
    await fixture.whenStable();
    expect(toggle?.getAttribute('aria-label')).toBe('مخفی شود');
  });
});

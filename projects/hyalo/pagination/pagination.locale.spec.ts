import { TestBed } from '@angular/core/testing';
import { provideHyalo } from '@hyalo/angular/core';
import { describe, expect, it } from 'vitest';
import { HyPagination } from './pagination';

describe('HyPagination localization', () => {
  it('uses localized navigation text and retains per-instance overrides', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa' })] });
    const fixture = TestBed.createComponent(HyPagination);
    fixture.componentRef.setInput('total', 20);
    fixture.componentRef.setInput('nextLabel', 'بعدی');
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('nav')?.getAttribute('aria-label')).toBe('صفحه‌بندی');
    expect(element.querySelector('button[aria-label="صفحهٔ قبل"]')).not.toBeNull();
    expect(element.querySelector('button[aria-label="صفحه ۱"]')).not.toBeNull();
    expect(element.querySelector('button[aria-label="بعدی"]')).not.toBeNull();
  });
});

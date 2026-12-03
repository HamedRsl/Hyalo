import { HyLocale, provideHyalo } from '@hyalo/angular/core';
import { TestBed } from '@angular/core/testing';
import { HyBreadcrumb } from './breadcrumb';
import { expectNoAxeViolations } from '../src/testing/axe';
describe('HyBreadcrumb', () => {
  it('renders accessible semantic content', async () => {
    const fixture = TestBed.createComponent(HyBreadcrumb);
    fixture.componentRef.setInput('items', [{ label: 'Home', href: '/' }, { label: 'Current' }]);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[aria-current]').textContent).toBe('Current');
    expect(fixture.nativeElement.querySelectorAll('a').length).toBe(1);
    await expectNoAxeViolations(fixture.nativeElement);
  });
});

it('reacts to HyLocale but never overwrites an explicit navigation name', async () => {
  TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa' })] });
  const fixture = TestBed.createComponent(HyBreadcrumb);
  fixture.componentRef.setInput('items', [{ label: 'خانه' }]);
  await fixture.whenStable();
  const element: HTMLElement = fixture.nativeElement;
  const nav = element.querySelector('nav');
  expect(nav?.getAttribute('aria-label')).toBe('مسیر صفحه');
  TestBed.inject(HyLocale).setLocale('en');
  await fixture.whenStable();
  expect(nav?.getAttribute('aria-label')).toBe('Breadcrumb');
  fixture.componentRef.setInput('label', 'Custom trail');
  TestBed.inject(HyLocale).setLocale('fa-IR');
  await fixture.whenStable();
  expect(nav?.getAttribute('aria-label')).toBe('Custom trail');
});

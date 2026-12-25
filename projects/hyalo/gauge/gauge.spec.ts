import { vi } from 'vitest';
import { HyLocale, localeMessages, provideHyalo } from '@hyalo/angular/core';
import { TestBed } from '@angular/core/testing';
import { HY_GAUGE_MESSAGES, HyGauge } from './gauge';
import { gaugeArc } from './geometry';
import { expectNoAxeViolations } from '../src/testing/axe';

describe('HyGauge', () => {
  it('reports a bounded measurement and selects threshold tones without mutating bands', async () => {
    const f = TestBed.createComponent(HyGauge);
    const bands = Object.freeze([
      { to: 100, tone: 'danger' as const },
      { to: 60, tone: 'success' as const },
    ]);
    f.componentRef.setInput('label', 'Capacity');
    f.componentRef.setInput('value', 40);
    f.componentRef.setInput('unit', '%');
    f.componentRef.setInput('bands', bands);
    f.componentRef.setInput('needle', true);
    await f.whenStable();
    expect(f.nativeElement.getAttribute('data-tone')).toBe('success');
    expect(f.nativeElement.getAttribute('aria-valuetext')).toBe('40 %');
    expect(f.nativeElement.querySelectorAll('.tick')).toHaveLength(6);
    expect(f.nativeElement.querySelector('.needle')).not.toBeNull();
    expect(bands[0]?.to).toBe(100);
    await expectNoAxeViolations(f.nativeElement);
    f.componentRef.setInput('value', 150);
    f.componentRef.setInput('variant', 'semicircle');
    await f.whenStable();
    expect(f.nativeElement.getAttribute('aria-valuenow')).toBe('100');
    expect(f.nativeElement.getAttribute('data-tone')).toBe('danger');
    const fill = f.nativeElement.querySelector('.fill') as SVGPathElement;
    expect(fill.getAttribute('d')).toBe(gaugeArc(-90, 180));
    expect(fill.style.getPropertyValue('--_offset')).toBe('0');
    const needle = f.nativeElement.querySelector('.needle') as SVGLineElement;
    expect(needle.style.getPropertyValue('--_turn')).toBe('90deg');
  });
  it('keeps unknown readings distinct and bounds unsafe geometry inputs', async () => {
    const f = TestBed.createComponent(HyGauge);
    f.componentRef.setInput('label', 'Temperature');
    f.componentRef.setInput('value', NaN);
    f.componentRef.setInput('min', 5);
    f.componentRef.setInput('max', 5);
    f.componentRef.setInput('ticks', Infinity);
    f.componentRef.setInput('needle', true);
    await f.whenStable();
    expect(f.nativeElement.getAttribute('role')).toBe('img');
    expect(f.nativeElement.getAttribute('aria-label')).toContain('No reading');
    expect(f.nativeElement.hasAttribute('aria-valuenow')).toBe(false);
    expect(f.nativeElement.querySelector('.needle')).toBeNull();
    expect(f.nativeElement.querySelectorAll('.tick')).toHaveLength(0);
    expect(f.nativeElement.querySelector('.fill').classList).toContain('empty');
    await expectNoAxeViolations(f.nativeElement);
  });
});

it('localizes a missing gauge reading while keeping explicit emptyLabel overrides', async () => {
  TestBed.configureTestingModule({
    providers: [
      provideHyalo({
        locale: 'de',
        messages: [localeMessages('de', HY_GAUGE_MESSAGES, { emptyLabel: 'Keine Messung' })],
      }),
    ],
  });
  const f = TestBed.createComponent(HyGauge);
  f.componentRef.setInput('label', 'Voltage');
  f.componentRef.setInput('value', null);
  await f.whenStable();
  expect(f.nativeElement.getAttribute('aria-label')).toBe('Voltage: Keine Messung');
  TestBed.inject(HyLocale).setLocale('fa');
  await f.whenStable();
  expect(f.nativeElement.getAttribute('aria-label')).toBe('Voltage: بدون مقدار');
  f.componentRef.setInput('emptyLabel', 'No reading');
  await f.whenStable();
  expect(f.nativeElement.getAttribute('aria-label')).toBe('Voltage: No reading');
  f.componentRef.setInput('emptyLabel', '');
  await f.whenStable();
  expect(f.nativeElement.getAttribute('aria-label')).toBe('Voltage: ');
  f.componentRef.setInput('emptyLabel', undefined);
  f.componentRef.setInput('locale', 'invalid locale!');
  f.componentRef.setInput('value', 12);
  await f.whenStable();
  expect(f.nativeElement.getAttribute('aria-valuetext')).toBe('12');
});

it('holds an off-screen gauge at zero and fills it when it is first seen', async () => {
  let seen!: (entries: Partial<IntersectionObserverEntry>[]) => void;
  const disconnect = vi.fn();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: typeof seen) {
        seen = callback;
      }
      observe() {}
      disconnect = disconnect;
    },
  );
  try {
    const f = TestBed.createComponent(HyGauge);
    f.componentRef.setInput('label', 'Load');
    f.componentRef.setInput('value', 40);
    await f.whenStable();
    expect(f.nativeElement.getAttribute('data-view')).toBe('waiting');
    expect(f.nativeElement.getAttribute('aria-valuenow')).toBe('40');
    seen([{ isIntersecting: false }]);
    expect(f.nativeElement.getAttribute('data-view')).toBe('waiting');
    seen([{ isIntersecting: true }]);
    expect(f.nativeElement.getAttribute('data-view')).toBe('entered');
    expect(disconnect).toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

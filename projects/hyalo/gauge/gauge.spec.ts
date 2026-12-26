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

it('holds every gauge at zero until the observer reports a real intersection', async () => {
  type Entry = Partial<IntersectionObserverEntry>;
  let report!: (entries: Entry[]) => void;
  const observe = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: typeof report) {
        report = callback;
      }
      observe = observe;
      disconnect = disconnect;
    },
  );
  // Inside the window, but clipped by a scroll container.
  const rect = vi
    .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(0, 10, 100, 100));
  try {
    const f = TestBed.createComponent(HyGauge);
    f.componentRef.setInput('label', 'Load');
    f.componentRef.setInput('value', 40);
    await f.whenStable();
    const view = () => f.nativeElement.getAttribute('data-view');
    expect(observe).toHaveBeenCalledWith(f.nativeElement);
    expect(view()).toBe('waiting');
    expect(f.nativeElement.getAttribute('aria-valuenow')).toBe('40');
    report([{ isIntersecting: false, intersectionRatio: 0, intersectionRect: new DOMRect() }]);
    expect(view()).toBe('waiting');
    // Touching the edge of the container counts as intersecting, but nothing is visible yet.
    report([{ isIntersecting: true, intersectionRatio: 0, intersectionRect: new DOMRect() }]);
    expect(view()).toBe('waiting');
    // A collapsed parent: zero width, yet a full ratio.
    report([
      { isIntersecting: true, intersectionRatio: 1, intersectionRect: new DOMRect(0, 0, 0, 9) },
    ]);
    expect(view()).toBe('waiting');
    expect(disconnect).not.toHaveBeenCalled();
    report([
      { isIntersecting: true, intersectionRatio: 0.4, intersectionRect: new DOMRect(0, 0, 40, 90) },
    ]);
    expect(view()).toBe('entered');
    expect(disconnect).toHaveBeenCalledOnce();
  } finally {
    rect.mockRestore();
    vi.unstubAllGlobals();
  }
});

it('shows the reading at once when IntersectionObserver is unavailable', async () => {
  vi.stubGlobal('IntersectionObserver', undefined);
  try {
    const f = TestBed.createComponent(HyGauge);
    f.componentRef.setInput('label', 'Load');
    f.componentRef.setInput('value', 40);
    await f.whenStable();
    expect(f.nativeElement.hasAttribute('data-view')).toBe(false);
  } finally {
    vi.unstubAllGlobals();
  }
});

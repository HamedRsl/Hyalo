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

describe('first view', () => {
  let report!: (entries: Partial<IntersectionObserverEntry>[]) => void;
  let resized!: () => void;
  let size: { width: number; height: number };
  const intersection = { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() };
  const resize = { observe: vi.fn(), disconnect: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    size = { width: 100, height: 100 };
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof report) {
          report = callback;
        }
        observe = intersection.observe;
        unobserve = intersection.unobserve;
        disconnect = intersection.disconnect;
      },
    );
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: typeof resized) {
          resized = callback;
        }
        observe = resize.observe;
        disconnect = resize.disconnect;
      },
    );
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => size.width);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => size.height);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function render() {
    const f = TestBed.createComponent(HyGauge);
    f.componentRef.setInput('label', 'Load');
    f.componentRef.setInput('value', 40);
    await f.whenStable();
    return { f, view: () => f.nativeElement.getAttribute('data-view') };
  }

  it('holds every gauge at zero until the observer reports a real intersection', async () => {
    const { f, view } = await render();
    expect(intersection.observe).toHaveBeenCalledWith(f.nativeElement);
    expect(view()).toBe('waiting');
    expect(f.nativeElement.getAttribute('aria-valuenow')).toBe('40');
    report([{ isIntersecting: false, intersectionRatio: 0 }]);
    expect(view()).toBe('waiting');
    // Touching the edge of the container counts as intersecting, but nothing is visible yet.
    report([{ isIntersecting: true, intersectionRatio: 0 }]);
    expect(view()).toBe('waiting');
    expect(intersection.disconnect).not.toHaveBeenCalled();
    report([{ isIntersecting: true, intersectionRatio: 0.4 }]);
    expect(view()).toBe('entered');
    expect(intersection.disconnect).toHaveBeenCalledOnce();
    expect(resize.observe).not.toHaveBeenCalled();
  });

  it.each([
    ['width', { width: 0, height: 100 }],
    ['height', { width: 100, height: 0 }],
  ])('observes again once a gauge with no %s expands', async (_, collapsed) => {
    size = collapsed;
    const { f, view } = await render();
    report([{ isIntersecting: true, intersectionRatio: 1 }]);
    expect(view()).toBe('waiting');
    expect(resize.observe).toHaveBeenCalledWith(f.nativeElement);
    resized();
    expect(intersection.unobserve).not.toHaveBeenCalled();
    size = { width: 100, height: 100 };
    resized();
    expect(resize.disconnect).toHaveBeenCalledOnce();
    expect(intersection.unobserve).toHaveBeenCalledOnce();
    expect(intersection.observe).toHaveBeenCalledTimes(2);
    // Expanded, but the new report says it is out of view.
    report([{ isIntersecting: false, intersectionRatio: 0 }]);
    expect(view()).toBe('waiting');
    report([{ isIntersecting: true, intersectionRatio: 1 }]);
    expect(view()).toBe('entered');
    expect(intersection.disconnect).toHaveBeenCalledOnce();
  });

  it('stops both observers when a collapsed gauge is destroyed', async () => {
    size = { width: 0, height: 0 };
    const { f } = await render();
    report([{ isIntersecting: true, intersectionRatio: 1 }]);
    f.destroy();
    expect(intersection.disconnect).toHaveBeenCalledOnce();
    expect(resize.disconnect).toHaveBeenCalledOnce();
  });

  it('does not wait for a size it cannot observe', async () => {
    vi.stubGlobal('ResizeObserver', undefined);
    size = { width: 0, height: 100 };
    const { view } = await render();
    report([{ isIntersecting: true, intersectionRatio: 1 }]);
    expect(view()).toBe('entered');
  });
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

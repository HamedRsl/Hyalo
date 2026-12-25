import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HY_CHART_LOADER, HyChart } from './chart';
import { expectNoAxeViolations } from '../src/testing/axe';
describe('HyChart', () => {
  beforeEach(() =>
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
  afterEach(() => vi.unstubAllGlobals());
  it('keeps a readable data table and destroys instances on replacement and teardown', async () => {
    const configs: unknown[] = [],
      destroy = vi.fn();
    class FakeChart {
      constructor(_canvas: unknown, config: unknown) {
        configs.push(config);
      }
      destroy = destroy;
    }
    TestBed.configureTestingModule({
      providers: [
        { provide: HY_CHART_LOADER, useValue: () => Promise.resolve({ Chart: FakeChart }) },
      ],
    });
    vi.stubGlobal('IntersectionObserver', undefined);
    const fixture = TestBed.createComponent(HyChart);
    fixture.componentRef.setInput('label', 'Revenue');
    fixture.componentRef.setInput('summary', 'Revenue increased');
    fixture.componentRef.setInput('data', {
      labels: ['Jan', 'Feb'],
      series: [{ label: 'Revenue', values: [20, NaN] }],
    });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(2);
    expect(configs.length).toBeGreaterThan(0);
    await expectNoAxeViolations(fixture.nativeElement);
    const originalConstructions = configs.length;
    fixture.nativeElement.classList.add('unrelated-application-class');
    await Promise.resolve();
    await fixture.whenStable();
    expect(configs.length - originalConstructions).toBe(0);
    fixture.componentInstance.reinitialize();
    await fixture.whenStable();
    expect(configs.length - originalConstructions).toBe(1);
    fixture.componentRef.setInput('type', 'bar');
    await fixture.whenStable();
    expect(destroy).toHaveBeenCalled();
    const before = destroy.mock.calls.length;
    fixture.destroy();
    expect(destroy.mock.calls.length).toBe(before + 1);
  });
  it('preserves the external tooltip and token scales with partial consumer options', async () => {
    let config!: {
      options: {
        plugins: { tooltip: { enabled: boolean; external: unknown } };
        scales: { y: { max: number; ticks: { color: string } } };
      };
    };
    class Chart {
      constructor(_canvas: unknown, value: unknown) {
        config = value as typeof config;
      }
      destroy() {}
    }
    TestBed.configureTestingModule({
      providers: [{ provide: HY_CHART_LOADER, useValue: async () => ({ Chart }) }],
    });
    vi.stubGlobal('IntersectionObserver', undefined);
    const f = TestBed.createComponent(HyChart);
    f.componentRef.setInput('label', 'Revenue');
    f.componentRef.setInput('data', {
      labels: ['Jan'],
      series: [{ label: 'Sales', values: [20] }],
    });
    f.componentRef.setInput('options', {
      plugins: { legend: { display: false } },
      scales: { y: { max: 100 } },
    });
    await f.whenStable();
    expect(config.options.plugins.tooltip.enabled).toBe(false);
    expect(config.options.plugins.tooltip.external).toBeTypeOf('function');
    expect(config.options.scales.y.max).toBe(100);
    expect(config.options.scales.y.ticks.color).toBeTruthy();
    f.destroy();
  });
  it('prewarms 24 charts through one 150px observer, preserves individual visibility and releases all targets', async () => {
    @Component({
      imports: [HyChart],
      template: `@for (item of items(); track item) {
        <section><hy-chart [label]="'Series ' + item" [data]="chartData" /></section>
      }`,
    })
    class Host {
      readonly items = signal(Array.from({ length: 24 }, (_, i) => i));
      readonly chartData = { labels: ['Jan'], series: [{ label: 'Volume', values: [20] }] };
    }
    class Observer {
      static instances: Observer[] = [];
      readonly observe = vi.fn();
      readonly unobserve = vi.fn();
      readonly disconnect = vi.fn();
      queued: IntersectionObserverEntry[] = [];
      takeRecords(): IntersectionObserverEntry[] {
        return this.queued.splice(0);
      }
      constructor(
        readonly callback: IntersectionObserverCallback,
        readonly options: IntersectionObserverInit,
      ) {
        Observer.instances.push(this);
      }
      entry(target: Element, isIntersecting: boolean): IntersectionObserverEntry {
        return { target, isIntersecting } as IntersectionObserverEntry;
      }
      emit(target: Element, visible: boolean): void {
        this.callback([this.entry(target, visible)], this as unknown as IntersectionObserver);
      }
    }
    const constructed: HTMLElement[] = [];
    const destroy = vi.fn();
    class Chart {
      constructor(canvas: HTMLCanvasElement) {
        constructed.push(canvas.closest('hy-chart')!);
      }
      destroy = destroy;
    }
    vi.stubGlobal('IntersectionObserver', Observer);
    TestBed.configureTestingModule({
      providers: [{ provide: HY_CHART_LOADER, useValue: async () => ({ Chart }) }],
    });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const charts = [...fixture.nativeElement.querySelectorAll('hy-chart')] as HTMLElement[];
    expect(charts).toHaveLength(24);
    expect(Observer.instances).toHaveLength(1);
    const observer = Observer.instances[0]!;
    expect(observer.options.rootMargin).toBe('150px');
    expect(observer.observe).toHaveBeenCalledTimes(24);
    expect(constructed).toHaveLength(0);
    observer.emit(charts[0]!, true);
    await fixture.whenStable();
    expect(constructed).toEqual([charts[0]]);
    observer.queued.push(observer.entry(charts[1]!, true));
    fixture.componentInstance.items.set([1]);
    await fixture.whenStable();
    expect(constructed).toEqual([charts[0], charts[1]]);
    expect(observer.unobserve).toHaveBeenCalledTimes(23);
    expect(observer.disconnect).not.toHaveBeenCalled();
    expect(destroy).toHaveBeenCalledOnce();
    observer.emit(charts[0]!, true);
    await fixture.whenStable();
    expect(constructed).toHaveLength(2);
    fixture.destroy();
    expect(observer.disconnect).toHaveBeenCalledOnce();
    expect(destroy).toHaveBeenCalledTimes(2);
  });
  it('ignores a late engine load after destruction', async () => {
    let resolve: ((value: unknown) => void) | undefined;
    const engine = new Promise((r) => (resolve = r)),
      construct = vi.fn();
    TestBed.configureTestingModule({
      providers: [{ provide: HY_CHART_LOADER, useValue: () => engine }],
    });
    vi.stubGlobal('IntersectionObserver', undefined);
    const fixture = TestBed.createComponent(HyChart);
    fixture.componentRef.setInput('label', 'Revenue');
    fixture.componentRef.setInput('data', {
      labels: ['Jan'],
      series: [{ label: 'Revenue', values: [20] }],
    });
    fixture.detectChanges();
    TestBed.tick();
    fixture.destroy();
    resolve?.({ Chart: construct });
    await Promise.resolve();
    expect(construct).not.toHaveBeenCalled();
  });
});

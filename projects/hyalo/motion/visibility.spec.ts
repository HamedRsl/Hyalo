import { Component, Directive, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { injectHyVisibility } from './visibility';

@Directive({ selector: '[hyVisibilityProbe]' })
class VisibilityProbe {
  readonly visible = injectHyVisibility();
  readonly duplicate = injectHyVisibility();
}

@Component({
  imports: [VisibilityProbe],
  template: '@for (item of items(); track item) { <div hyVisibilityProbe></div> }',
})
class Host {
  readonly items = signal(Array.from({ length: 100 }, (_, i) => i));
}

class Observer {
  static instances: Observer[] = [];
  readonly observe = vi.fn();
  readonly unobserve = vi.fn();
  readonly disconnect = vi.fn();
  readonly takeRecords = () => [];
  constructor(private readonly callback: IntersectionObserverCallback) {
    Observer.instances.push(this);
  }
  emit(target: Element, isIntersecting: boolean): void {
    this.callback(
      [{ target, isIntersecting } as IntersectionObserverEntry],
      this as unknown as IntersectionObserver,
    );
  }
}

describe('shared document visibility', () => {
  beforeEach(() => {
    Observer.instances = [];
    vi.stubGlobal('IntersectionObserver', Observer);
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('uses one observer and one document listener for 100 hosts and duplicate subscriptions', async () => {
    const add = vi.spyOn(document, 'addEventListener');
    const remove = vi.spyOn(document, 'removeEventListener');
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const probes = fixture.debugElement.queryAll(By.directive(VisibilityProbe));
    expect(probes).toHaveLength(100);
    expect(Observer.instances).toHaveLength(1);
    const observer = Observer.instances[0]!;
    expect(observer.observe).toHaveBeenCalledTimes(100);
    expect(add.mock.calls.filter(([name]) => name === 'visibilitychange')).toHaveLength(1);
    const first = probes[0]!.injector.get(VisibilityProbe);
    const other = probes[1]!.injector.get(VisibilityProbe);
    expect(first.visible()).toBe(false);
    observer.emit(probes[0]!.nativeElement, true);
    expect(first.visible()).toBe(true);
    expect(first.duplicate()).toBe(true);
    expect(other.visible()).toBe(false);
    vi.mocked(Object.getOwnPropertyDescriptor(document, 'visibilityState')!.get!).mockReturnValue(
      'hidden',
    );
    document.dispatchEvent(new Event('visibilitychange'));
    expect(first.visible()).toBe(false);
    vi.mocked(Object.getOwnPropertyDescriptor(document, 'visibilityState')!.get!).mockReturnValue(
      'visible',
    );
    document.dispatchEvent(new Event('visibilitychange'));
    expect(first.visible()).toBe(true);
    fixture.componentInstance.items.set([1]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(observer.unobserve).toHaveBeenCalledTimes(99);
    expect(observer.disconnect).not.toHaveBeenCalled();
    fixture.destroy();
    expect(observer.disconnect).toHaveBeenCalledOnce();
    expect(remove.mock.calls.filter(([name]) => name === 'visibilitychange')).toHaveLength(1);
  });
});

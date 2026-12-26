import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HyMotionDirective, provideHyaloMotion } from './motion-kit';

@Component({
  imports: [HyMotionDirective],
  template: '<button [hyMotion]="name()" motionTrigger="press">Play</button>',
})
class Fixture {
  readonly name = signal('spring-pop');
}

describe('HyMotionDirective', () => {
  it('loads only on click; cancels old work when the name changes or host is destroyed', async () => {
    const cancel = vi.fn();
    const animate = vi.fn(() => ({ ready: Promise.resolve(), cancel }));
    const load = vi.fn(async () => ({ animate }));
    TestBed.configureTestingModule({ providers: [provideHyaloMotion({ load })] });
    const fixture = TestBed.createComponent(Fixture);
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(load).not.toHaveBeenCalled();
    button.click();
    await fixture.whenStable();
    await Promise.resolve();
    expect(load).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(animate).toHaveBeenCalledWith(button, 'spring-pop', {}));
    fixture.componentInstance.name.set('rise-in');
    await fixture.whenStable();
    expect(cancel).toHaveBeenCalledTimes(1);
    button.click();
    await fixture.whenStable();
    await Promise.resolve();
    expect(load).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(animate).toHaveBeenLastCalledWith(button, 'rise-in', {}));
    fixture.destroy();
    expect(cancel).toHaveBeenCalledTimes(2);
  });

  it('keeps a play() that is called before the first render', async () => {
    const animate = vi.fn(() => ({ ready: Promise.resolve(), cancel: vi.fn() }));
    TestBed.configureTestingModule({
      providers: [provideHyaloMotion({ load: async () => ({ animate }) })],
    });
    const fixture = TestBed.createComponent(Fixture);
    const motion = fixture.debugElement.children[0]!.injector.get(HyMotionDirective);
    motion.play();
    await fixture.whenStable();
    await vi.waitFor(() => expect(animate).toHaveBeenCalledOnce());
  });

  it('warns once per host when no motion provider is registered', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    TestBed.createComponent(Fixture);
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('provideHyaloMotion()'));
    warn.mockRestore();
  });

  it('ignores a stale resolution after teardown', async () => {
    const animate = vi.fn(() => ({ ready: Promise.resolve(), cancel: vi.fn() }));
    let resolve!: (value: { animate: typeof animate }) => void;
    const load = vi.fn(
      () =>
        new Promise<{ animate: typeof animate }>((done) => {
          resolve = done;
        }),
    );
    TestBed.configureTestingModule({ providers: [provideHyaloMotion({ load })] });
    const fixture = TestBed.createComponent(Fixture);
    await fixture.whenStable();
    fixture.nativeElement.querySelector('button').click();
    await Promise.resolve();
    fixture.destroy();
    resolve({ animate });
    await Promise.resolve();
    await Promise.resolve();
    expect(animate).not.toHaveBeenCalled();
  });
});

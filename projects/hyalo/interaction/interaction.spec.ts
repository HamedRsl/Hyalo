import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HyInteractive } from '@hyalo/angular/core';
import { HyMotion } from '@hyalo/angular/motion';

import { HyReveal } from './reveal';
import { HyRipple } from './ripple';

type IoCallback = (entries: Partial<IntersectionObserverEntry>[]) => void;

class FakeObserver {
  static last: FakeObserver;
  constructor(readonly callback: IoCallback) {
    FakeObserver.last = this;
  }
  observe(): void {}
  readonly disconnect = vi.fn();
  emit(isIntersecting: boolean): void {
    this.callback([{ isIntersecting }]);
  }
}

@Component({
  imports: [HyInteractive, HyReveal, HyRipple],
  template: `
    <button hyInteractive hyRipple>Press</button>
    <section hyReveal [revealDelay]="120" [revealRepeat]="repeat()">
      Below the fold <button>Focus me</button>
    </section>
  `,
})
class Host {
  readonly repeat = signal(false);
}

describe('interaction directives', () => {
  beforeEach(() => vi.stubGlobal('IntersectionObserver', FakeObserver));
  afterEach(() => vi.unstubAllGlobals());

  it('reports hover and press as data attributes', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    button.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    button.dispatchEvent(new PointerEvent('pointerdown'));
    await fixture.whenStable();
    expect(button.dataset['hover']).toBe('true');
    expect(button.dataset['press']).toBe('true');
    button.dispatchEvent(new PointerEvent('pointerleave'));
    await fixture.whenStable();
    expect(button.hasAttribute('data-hover')).toBe(false);
  });

  it('ignores hover from touch', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    button.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' }));
    await fixture.whenStable();
    expect(button.hasAttribute('data-hover')).toBe(false);
  });

  it('hides off-screen content and shows it on intersection', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const section: HTMLElement = fixture.nativeElement.querySelector('section');
    expect(section.hasAttribute('data-hy-reveal')).toBe(false);
    FakeObserver.last.emit(false);
    expect(section.dataset['hyReveal']).toBe('hidden');
    FakeObserver.last.emit(true);
    expect(section.dataset['hyReveal']).toBe('shown');
    expect(section.style.getPropertyValue('--hy-reveal-delay')).toBe('120ms');
  });

  it('leaves content that starts on screen untouched', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    FakeObserver.last.emit(true);
    expect(fixture.nativeElement.querySelector('section').hasAttribute('data-hy-reveal')).toBe(
      false,
    );
  });

  it('never hides content with reduced motion', async () => {
    TestBed.inject(HyMotion).setReduced(true);
    const observer = vi.fn();
    vi.stubGlobal('IntersectionObserver', observer);
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    expect(observer).not.toHaveBeenCalled();
    TestBed.inject(HyMotion).setReduced(null);
  });

  it('reveals immediately on focus and never re-hides a one-shot element', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const section: HTMLElement = fixture.nativeElement.querySelector('section');
    const observer = FakeObserver.last;
    observer.emit(false);
    expect(section.dataset['hyReveal']).toBe('hidden');
    const button: HTMLButtonElement = section.querySelector('button')!;
    button.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    expect(section.dataset['hyReveal']).toBe('shown');
    observer.emit(false);
    expect(section.dataset['hyReveal']).toBe('shown');
    expect(observer.disconnect).toHaveBeenCalled();
  });

  it('reveals and disconnects when reduced motion changes while waiting', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const section: HTMLElement = fixture.nativeElement.querySelector('section');
    const observer = FakeObserver.last;
    observer.emit(false);
    expect(section.dataset['hyReveal']).toBe('hidden');
    const motion = TestBed.inject(HyMotion);
    motion.setReduced(true);
    await fixture.whenStable();
    expect(section.dataset['hyReveal']).toBe('shown');
    expect(observer.disconnect).toHaveBeenCalled();
    observer.emit(false);
    motion.setReduced(null);
    await fixture.whenStable();
    expect(section.dataset['hyReveal']).toBe('shown');
  });
  it('shows hidden content when repeating is turned off', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.repeat.set(true);
    await fixture.whenStable();
    const section: HTMLElement = fixture.nativeElement.querySelector('section');
    const observer = FakeObserver.last;
    observer.emit(true);
    observer.emit(false);
    expect(section.dataset['hyReveal']).toBe('hidden');
    fixture.componentInstance.repeat.set(false);
    await fixture.whenStable();
    expect(section.dataset['hyReveal']).toBe('shown');
  });

  it('responds to a live OS preference and resumes repeating only after motion is restored', async () => {
    const media = new EventTarget() as MediaQueryList & { matches: boolean };
    media.matches = false;
    vi.stubGlobal('matchMedia', (query: string) =>
      query.includes('prefers-reduced-motion') ? media : { matches: false },
    );
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.repeat.set(true);
    await fixture.whenStable();
    const section: HTMLElement = fixture.nativeElement.querySelector('section');
    const firstObserver = FakeObserver.last;
    firstObserver.emit(false);
    expect(section.dataset['hyReveal']).toBe('hidden');
    media.matches = true;
    media.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(section.dataset['hyReveal']).toBe('shown');
    firstObserver.emit(false);
    expect(section.dataset['hyReveal']).toBe('shown');
    media.matches = false;
    media.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    const resumed = FakeObserver.last;
    expect(resumed).not.toBe(firstObserver);
    resumed.emit(true);
    expect(section.dataset['hyReveal']).toBe('shown');
    resumed.emit(false);
    expect(section.dataset['hyReveal']).toBe('hidden');
    fixture.destroy();
    expect(resumed.disconnect).toHaveBeenCalled();
  });
  it('adds and cleans up a ripple on press', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    button.dispatchEvent(new PointerEvent('pointerdown', { button: 0 }));
    const wave = button.querySelector('.hy-ripple');
    expect(wave?.getAttribute('aria-hidden')).toBe('true');
    wave?.dispatchEvent(new Event('animationend'));
    expect(button.querySelector('.hy-ripple')).toBeNull();
  });
});

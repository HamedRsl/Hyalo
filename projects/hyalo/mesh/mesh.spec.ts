import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHyalo } from '@hyalo/angular/core';
import { HyMotion } from '@hyalo/angular/motion';
import { HyMesh } from './mesh';
import { expectNoAxeViolations } from '../src/testing/axe';

@Component({
  imports: [HyMesh],
  template: `<hy-mesh [animated]="animated()"><p>Ambient surface</p></hy-mesh>`,
})
class Host {
  readonly animated = signal(true);
}

describe('HyMesh', () => {
  beforeEach(() => {
    // Pin the tier: on a machine with two or fewer cores Hyalo detects low fidelity and turns motion off.
    TestBed.configureTestingModule({ providers: [provideHyalo({ fidelity: 'high' })] });
    TestBed.inject(HyMotion).setReduced(false);
  });

  afterEach(() => {
    TestBed.inject(HyMotion).setReduced(null);
  });

  it('renders projected content, toggles pause/play aria-pressed state, and passes axe', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const content = fixture.nativeElement.querySelector('.content') as HTMLElement | null;
    expect(content?.textContent).toContain('Ambient surface');

    const mesh = fixture.nativeElement.querySelector('hy-mesh') as HTMLElement;
    expect(mesh.getAttribute('data-enabled')).toBe('true');
    expect(mesh.getAttribute('data-animate')).toBe('true');

    const toggle = fixture.nativeElement.querySelector('button') as HTMLButtonElement | null;
    expect(toggle?.disabled).toBe(false);
    expect(toggle?.getAttribute('aria-pressed')).toBe('false');
    expect(toggle?.textContent?.trim()).toBe('Pause background');

    toggle?.click();
    await fixture.whenStable();
    expect(toggle?.getAttribute('aria-pressed')).toBe('true');
    expect(toggle?.textContent?.trim()).toBe('Play background');
    expect(mesh.getAttribute('data-animate')).toBe('false');

    toggle?.click();
    await fixture.whenStable();
    expect(toggle?.getAttribute('aria-pressed')).toBe('false');
    expect(toggle?.textContent?.trim()).toBe('Pause background');
    expect(mesh.getAttribute('data-animate')).toBe('true');

    await expectNoAxeViolations(fixture.nativeElement);
  });

  it('disables the button and stays still under reduced motion', async () => {
    TestBed.inject(HyMotion).setReduced(true);
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();

    const mesh = fixture.nativeElement.querySelector('hy-mesh') as HTMLElement;
    const toggle = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(mesh.getAttribute('data-enabled')).toBe('false');
    expect(mesh.getAttribute('data-animate')).toBe('false');
    expect(toggle.disabled).toBe(true);
    expect(toggle.textContent?.trim()).toBe('Animation disabled');
  });

  it('shows no button when the mesh is not animated', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.animated.set(false);
    await fixture.whenStable();

    const mesh = fixture.nativeElement.querySelector('hy-mesh') as HTMLElement;
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    expect(mesh.getAttribute('data-animate')).toBe('false');
    expect(mesh.getAttribute('data-enabled')).toBe('false');
  });
});

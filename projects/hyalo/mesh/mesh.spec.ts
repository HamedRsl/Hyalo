import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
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

    const toggle = fixture.nativeElement.querySelector('button') as HTMLButtonElement | null;
    expect(toggle?.disabled).toBe(false);
    expect(toggle?.getAttribute('aria-pressed')).toBe('false');
    expect(toggle?.textContent?.trim()).toBe('Pause background');

    toggle?.click();
    await fixture.whenStable();
    expect(toggle?.getAttribute('aria-pressed')).toBe('true');
    expect(toggle?.textContent?.trim()).toBe('Play background');

    toggle?.click();
    await fixture.whenStable();
    expect(toggle?.getAttribute('aria-pressed')).toBe('false');
    expect(toggle?.textContent?.trim()).toBe('Pause background');

    await expectNoAxeViolations(fixture.nativeElement);
  });
});

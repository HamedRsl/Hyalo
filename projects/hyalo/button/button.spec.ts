import { expectNoAxeViolations } from '../src/testing/axe';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HyFidelity, provideHyalo } from '@hyalo/angular/core';
import { HyButton } from './button';

@Component({
  imports: [HyButton],
  template: `
    <button hyButton variant="glass" [loading]="loading()" (click)="clicks = clicks + 1">
      Save
    </button>
    <a hyButton href="/x" [disabled]="true" (click)="clicks = clicks + 1">Link</a>
    <button hyButton disabled>Off</button>
  `,
})
class Host {
  readonly loading = signal(false);
  clicks = 0;
}

describe('HyButton', () => {
  it('reflects variant, size and tone defaults', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ fidelity: 'high' })] });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(button.dataset['variant']).toBe('glass');
    expect(button.dataset['size']).toBe('md');
    expect(button.dataset['tone']).toBe('primary');
    expect(button.classList).toContain('hy-glass');
    expect(button.dataset['material']).toBe('frosted');
  });

  it('takes the secondary tone from config', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ tone: 'secondary' })] });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(button.dataset['tone']).toBe('secondary');
  });

  it('follows the configured material and goes solid on the low tier', async () => {
    TestBed.configureTestingModule({
      providers: [provideHyalo({ fidelity: 'high', material: 'clear' })],
    });
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    expect(button.dataset['material']).toBe('clear');
    TestBed.inject(HyFidelity).setTier('low');
    await fixture.whenStable();
    expect(button.dataset['material']).toBe('solid');
  });

  it('blocks clicks while loading but stays focusable', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.loading.set(true);
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    button.click();
    expect(fixture.componentInstance.clicks).toBe(0);
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.disabled).toBe(false);
    const label = button.querySelector<HTMLElement>('.hy-button__label')!;
    const spinner = button.querySelector<HTMLElement>('.hy-button__spinner')!;
    expect(label.textContent?.trim()).toBe('Save');
    expect(label.getAttribute('aria-hidden')).toBeNull();
    expect(getComputedStyle(label).visibility).not.toBe('hidden');
    expect(spinner.getAttribute('aria-hidden')).toBe('true');
    expect(spinner.querySelector('circle')).not.toBeNull();
    expect(spinner.querySelector('path')).not.toBeNull();
    await expectNoAxeViolations(fixture.nativeElement);
  });

  it('disables links with aria-disabled and removes them from the tab order', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const link: HTMLAnchorElement = fixture.nativeElement.querySelector('a');
    link.click();
    expect(fixture.componentInstance.clicks).toBe(0);
    expect(link.getAttribute('aria-disabled')).toBe('true');
    expect(link.tabIndex).toBe(-1);
  });

  it('uses the native disabled attribute on buttons', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const off = fixture.nativeElement.querySelectorAll('button')[1] as HTMLButtonElement;
    expect(off.disabled).toBe(true);
  });
});

describe('HyButton accessibility', () => {
  it('has no axe violations', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    await expectNoAxeViolations(fixture.nativeElement);
  });
});

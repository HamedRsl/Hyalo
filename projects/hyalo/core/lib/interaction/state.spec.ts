import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HyInteractive } from './state';

@Component({
  imports: [HyInteractive],
  template: `<button hyInteractive>Press</button>`,
})
class Host {}

// Hover and the touch rule are covered with the other directives in
// interaction/interaction.spec.ts.
describe('HyInteractive', () => {
  async function setup() {
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    const button: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    return { fixture, button };
  }

  it('releases press on pointerup and pointercancel', async () => {
    const { fixture, button } = await setup();
    for (const release of ['pointerup', 'pointercancel']) {
      button.dispatchEvent(new PointerEvent('pointerdown'));
      await fixture.whenStable();
      expect(button.dataset['press']).toBe('true');
      button.dispatchEvent(new PointerEvent(release));
      await fixture.whenStable();
      expect(button.hasAttribute('data-press')).toBe(false);
    }
  });

  it('mirrors the browser focus-visible decision and clears it on blur', async () => {
    const { fixture, button } = await setup();
    const matches = vi.spyOn(button, 'matches').mockReturnValue(true);
    button.focus();
    await fixture.whenStable();
    expect(matches).toHaveBeenCalledWith(':focus-visible');
    expect(button.dataset['focusVisible']).toBe('true');
    button.blur();
    await fixture.whenStable();
    expect(button.hasAttribute('data-focus-visible')).toBe(false);
    matches.mockReturnValue(false);
    button.focus();
    await fixture.whenStable();
    expect(button.hasAttribute('data-focus-visible')).toBe(false);
  });
});

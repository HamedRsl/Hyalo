import { Directive, ElementRef, inject, signal } from '@angular/core';

/**
 * Mirrors interaction state to data attributes so glass effects can stay in
 * CSS: `data-hover`, `data-press` and `data-focus-visible`.
 *
 * Hover is only reported for mouse and pen, so touch screens never get a
 * stuck hover state.
 */
@Directive({
  selector: '[hyInteractive]',
  host: {
    '[attr.data-hover]': 'hovered() || null',
    '[attr.data-press]': 'pressed() || null',
    '[attr.data-focus-visible]': 'focusVisible() || null',
    '(focus)': 'onFocus()',
    '(blur)': 'focusVisible.set(false)',
    '(pointerenter)': 'onEnter($event)',
    '(pointerleave)': 'hovered.set(false); pressed.set(false)',
    '(pointerdown)': 'pressed.set(true)',
    '(pointerup)': 'pressed.set(false)',
    '(pointercancel)': 'pressed.set(false)',
  },
})
export class HyInteractive {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly hovered = signal(false);
  protected readonly pressed = signal(false);
  protected readonly focusVisible = signal(false);

  protected onFocus(): void {
    // Match the native focus-ring decision, including programmatic focus after a key press.
    this.focusVisible.set(this.host.nativeElement.matches(':focus-visible'));
  }

  protected onEnter(event: PointerEvent): void {
    if (event.pointerType !== 'touch') this.hovered.set(true);
  }
}

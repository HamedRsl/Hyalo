import { ApplicationRef, DestroyRef, Injector, afterNextRender, inject } from '@angular/core';

/**
 * Keeps keys that are pressed faster than the app renders.
 *
 * Angular Aria's combobox hands a key to its list while rendering, and remembers only the
 * latest one. An Enter that arrives in the same frame as ArrowDown would replace it and pick
 * the wrong option. So a key first finishes the render that the previous key still waits for.
 *
 * Call it in an injection context with an element that contains the combobox.
 */
export function keepQuickKeys(container: HTMLElement): void {
  const app = inject(ApplicationRef);
  const injector = inject(Injector);
  const destroyRef = inject(DestroyRef);
  let unrendered = false;
  const onKeydown = (event: KeyboardEvent): void => {
    // The list can be inside the container too, and gets its keys during a render.
    if ((event.target as Element).getAttribute('role') !== 'combobox') return;
    if (unrendered) app.tick();
    // The render may have closed and removed the component.
    if (destroyRef.destroyed) return;
    unrendered = true;
    afterNextRender({ read: () => (unrendered = false) }, { injector });
  };
  afterNextRender(() => {
    // Capture, so this runs before the combobox sees the key.
    container.addEventListener('keydown', onKeydown, true);
    destroyRef.onDestroy(() => container.removeEventListener('keydown', onKeydown, true));
  });
}

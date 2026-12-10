const editable = 'textarea, input, [contenteditable]';
const nonTextInput = 'button checkbox color file hidden image radio range reset submit';
const excludedTypes = new Set(nonTextInput.split(' '));

function isEditing(document: Document): boolean {
  const active = document.activeElement?.closest(editable);
  if (!active || active.matches(':disabled, [readonly], [inputmode="none"]')) return false;
  if (active.tagName === 'INPUT') return !excludedTypes.has((active as HTMLInputElement).type);
  return active.tagName === 'TEXTAREA' || (active as HTMLElement).isContentEditable;
}

/**
 * Follow the visible viewport while an editable control has focus. Browser chrome
 * and pinch zoom also resize the visible viewport, so their geometry alone does not
 * imply a software keyboard. Call after rendering and dispose with the owner.
 */
export function trackMobileViewport(element: HTMLElement, changed?: (overlap: number) => void): () => void {
  const document = element.ownerDocument;
  const view = document.defaultView;
  const viewport = view?.visualViewport;
  if (!view || !viewport) return () => undefined;

  let frame: number | undefined;
  let previousOverlap = 0;
  let previousHeight = 0;
  const invalidate = (): void => {
    if (frame !== undefined) return;
    frame = view.requestAnimationFrame(() => {
      frame = undefined;
      const overlap =
        Math.abs(viewport.scale - 1) < 0.01 && isEditing(document)
          ? Math.max(0, Math.round(view.innerHeight - viewport.height - viewport.offsetTop))
          : 0;
      const height = overlap ? Math.round(viewport.height) : 0;
      if (overlap === previousOverlap && height === previousHeight) return;
      previousOverlap = overlap;
      previousHeight = height;
      if (overlap) {
        element.style.setProperty('--_hy-keyboard-overlap', overlap + 'px');
        element.style.setProperty('--_hy-keyboard-viewport', height + 'px');
      } else {
        element.style.removeProperty('--_hy-keyboard-overlap');
        element.style.removeProperty('--_hy-keyboard-viewport');
      }
      changed?.(overlap);
    });
  };
  viewport.addEventListener('resize', invalidate);
  viewport.addEventListener('scroll', invalidate);
  view.addEventListener('resize', invalidate);
  document.addEventListener('focusin', invalidate);
  document.addEventListener('focusout', invalidate);
  invalidate();
  return () => {
    viewport.removeEventListener('resize', invalidate);
    viewport.removeEventListener('scroll', invalidate);
    view.removeEventListener('resize', invalidate);
    document.removeEventListener('focusin', invalidate);
    document.removeEventListener('focusout', invalidate);
    if (frame !== undefined) view.cancelAnimationFrame(frame);
    element.style.removeProperty('--_hy-keyboard-overlap');
    element.style.removeProperty('--_hy-keyboard-viewport');
  };
}

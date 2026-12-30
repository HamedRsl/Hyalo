const editable = 'textarea, input, [contenteditable]';
const nonTextInput = 'button checkbox color file hidden image radio range reset submit';
const excludedTypes = new Set(nonTextInput.split(' '));

function activeFocus(document: Document): { element: Element | null; roots: ShadowRoot[] } {
  let element = document.activeElement;
  const roots: ShadowRoot[] = [];
  while (element?.shadowRoot?.activeElement) {
    const root: ShadowRoot = element.shadowRoot;
    roots.push(root);
    element = root.activeElement;
  }
  return { element, roots };
}

function editableControl(element: Element | null): HTMLElement | null {
  const active = element?.closest<HTMLElement>(editable);
  if (!active || active.matches(':disabled, [readonly], [inputmode="none"]')) return null;
  if (active.tagName === 'INPUT') {
    return excludedTypes.has((active as HTMLInputElement).type) ? null : active;
  }
  return active.tagName === 'TEXTAREA' || active.isContentEditable ? active : null;
}

/**
 * Android keyboards hide their suggestion strip for a moment when focus moves to
 * another field, so a small height gain counts only once it has lasted this long.
 */
const growthDelay = 200;

/** Find the focused editor inside an overlay, stepping through nested open shadow roots. */
export function focusedMobileEditor(container: HTMLElement): HTMLElement | null {
  const { element, roots } = activeFocus(container.ownerDocument);
  return container.contains(element) || roots.some((root) => container.contains(root.host))
    ? editableControl(element)
    : null;
}

/**
 * Follow the visible viewport while an editable control has focus. Browser chrome
 * and pinch zoom also resize the visible viewport, so their geometry alone does not
 * imply a software keyboard. Call after rendering and dispose with the owner.
 */
export function trackMobileViewport(
  element: HTMLElement,
  changed?: (overlap: number) => void,
): () => void {
  const document = element.ownerDocument;
  const view = document.defaultView;
  const viewport = view?.visualViewport;
  if (!view || !viewport) return () => undefined;

  let frame: number | undefined;
  let growthTimer: ReturnType<typeof setTimeout> | undefined;
  let growthSettled = false;
  let previousOverlap = 0;
  let previousHeight = 0;
  let previousEditor: HTMLElement | null = null;
  let trackedRoots: ShadowRoot[] = [];
  const invalidate = (): void => {
    if (frame !== undefined) return;
    frame = view.requestAnimationFrame(() => {
      frame = undefined;
      const { element: active, roots } = activeFocus(document);
      syncRoots(roots);
      const editor = editableControl(active);
      // The layout viewport excludes classic scrollbars, as does visualViewport.
      const layoutHeight = document.documentElement.clientHeight || view.innerHeight;
      // The visual viewport may pan to the layout viewport's bottom edge while the
      // keyboard is open. The remaining bottom overlap can then be zero, even
      // though an overlay must still fit within the smaller visible height.
      const keyboardVisible =
        Math.abs(viewport.scale - 1) < 0.01 &&
        editor &&
        Math.round(layoutHeight - viewport.height) > 0;
      const overlap = keyboardVisible
        ? Math.max(0, Math.round(layoutHeight - viewport.height - viewport.offsetTop))
        : 0;
      const height = keyboardVisible ? Math.max(1, Math.round(viewport.height)) : 0;
      const grew = previousHeight > 0 && height > previousHeight;
      if (grew && !growthSettled) {
        growthTimer ??= setTimeout(() => {
          growthTimer = undefined;
          growthSettled = true;
          invalidate();
        }, growthDelay);
        return;
      }
      growthSettled = false;
      clearTimeout(growthTimer);
      growthTimer = undefined;
      if (
        overlap === previousOverlap &&
        height === previousHeight &&
        (!height || previousEditor === editor)
      )
        return;
      previousOverlap = overlap;
      previousHeight = height;
      previousEditor = height ? editor : null;
      if (height) {
        element.style.setProperty('--_hy-keyboard-overlap', overlap + 'px');
        element.style.setProperty('--_hy-keyboard-viewport', height + 'px');
      } else {
        element.style.removeProperty('--_hy-keyboard-overlap');
        element.style.removeProperty('--_hy-keyboard-viewport');
      }
      changed?.(overlap);
    });
  };
  // Focus transitions within one shadow root can be retargeted to the same host
  // and hidden from document listeners, even when keyboard geometry is unchanged.
  function syncRoots(roots: ShadowRoot[]): void {
    for (const root of trackedRoots) {
      if (roots.includes(root)) continue;
      root.removeEventListener('focusin', invalidate);
      root.removeEventListener('focusout', invalidate);
    }
    for (const root of roots) {
      if (trackedRoots.includes(root)) continue;
      root.addEventListener('focusin', invalidate);
      root.addEventListener('focusout', invalidate);
    }
    trackedRoots = roots;
  }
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
    syncRoots([]);
    if (frame !== undefined) view.cancelAnimationFrame(frame);
    clearTimeout(growthTimer);
    element.style.removeProperty('--_hy-keyboard-overlap');
    element.style.removeProperty('--_hy-keyboard-viewport');
  };
}

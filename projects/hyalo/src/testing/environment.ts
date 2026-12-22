import { TestBed } from '@angular/core/testing';

/** Unit tests choose their environmental inputs explicitly, not from prior test fixtures. */
const clearMotionMarkers = (): void => {
  document.documentElement.removeAttribute('data-hy-motion');
  document.documentElement.removeAttribute('data-hy-fidelity');
};

beforeEach(() => {
  clearMotionMarkers();
  // Provide a neutral media query environment for jsdom. Individual tests remain free
  // to opt into reduced motion, coarse/fine pointers, or an unavailable API.
  vi.stubGlobal('matchMedia', (media: string) => {
    const query = Object.assign(new EventTarget(), { matches: false, media, onchange: null });
    return Object.assign(query, {
      addListener: (listener: EventListener) => query.addEventListener('change', listener),
      removeListener: (listener: EventListener) => query.removeEventListener('change', listener),
    });
  });
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
});

afterEach(() => {
  // Destroy effects, listeners and scheduled work while their test doubles still exist.
  TestBed.resetTestingModule();
  clearMotionMarkers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

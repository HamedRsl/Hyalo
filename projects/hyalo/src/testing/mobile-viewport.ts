class MockVisualViewport extends EventTarget {
  height = document.documentElement.clientHeight || window.innerHeight;
  offsetTop = 0;
  scale = 1;
}

/** Installs a viewport whose keyboard geometry can be changed without a device. */
export function mockMobileViewport(): {
  readonly viewport: MockVisualViewport;
  readonly nextFrame: () => Promise<void>;
  readonly restore: () => void;
} {
  const descriptor = Object.getOwnPropertyDescriptor(window, 'visualViewport');
  const viewport = new MockVisualViewport();
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
  return {
    viewport,
    nextFrame: () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
    restore: () => {
      if (descriptor) Object.defineProperty(window, 'visualViewport', descriptor);
      else Reflect.deleteProperty(window, 'visualViewport');
    },
  };
}

import { TestBed } from '@angular/core/testing';
import { DocsSettings } from './settings';

const root = document.documentElement;
const sheets = (mode: string) =>
  Array.from(document.head.querySelectorAll<HTMLLinkElement>(`link[href="mode-${mode}.css"]`));
const shown = () => root.getAttribute('data-hy-mode');
const saved = () => localStorage.getItem('hy-mode');

async function settle(mode: string, result: 'load' | 'error'): Promise<void> {
  const link = sheets(mode).at(-1);
  if (!link) throw new Error(`No ${mode} stylesheet was requested.`);
  link.dispatchEvent(new Event(result));
  await new Promise((resolve) => setTimeout(resolve));
}

function reset(): void {
  localStorage.removeItem('hy-mode');
  root.removeAttribute('data-hy-mode');
  document.head.querySelectorAll('link[href^="mode-"]').forEach((link) => link.remove());
}

function boot(): DocsSettings {
  const settings = TestBed.inject(DocsSettings);
  TestBed.tick();
  return settings;
}

/** The state the script in index.html leaves behind while its stylesheet is on the way. */
function prePaint(mode: string): HTMLLinkElement {
  localStorage.setItem('hy-mode', mode);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.id = `hy-mode-${mode}`;
  link.setAttribute('href', `mode-${mode}.css`);
  link.onerror = () => {
    link.remove();
    if (shown() === mode) root.removeAttribute('data-hy-mode');
  };
  document.head.append(link);
  root.setAttribute('data-hy-mode', mode);
  return link;
}

describe('DocsSettings visual mode', () => {
  beforeEach(reset);
  afterEach(reset);

  it('reuses one request when a mode is picked again before it has loaded', async () => {
    const settings = boot();
    settings.setMode('inkplate');
    settings.setMode('');
    settings.setMode('inkplate');
    expect(sheets('inkplate')).toHaveLength(1);
    expect(shown()).toBeNull();
    expect(saved()).toBeNull();
    await settle('inkplate', 'load');
    expect(shown()).toBe('inkplate');
    expect(saved()).toBe('inkplate');
    settings.setMode('');
    settings.setMode('inkplate');
    await new Promise((resolve) => setTimeout(resolve));
    expect(shown()).toBe('inkplate');
    expect(sheets('inkplate')).toHaveLength(1);
  });

  it('ignores a stylesheet that arrives after a later pick', async () => {
    const settings = boot();
    settings.setMode('inkplate');
    settings.setMode('pectin');
    await settle('pectin', 'load');
    await settle('inkplate', 'load');
    expect(settings.mode()).toBe('pectin');
    expect(shown()).toBe('pectin');
    expect(saved()).toBe('pectin');
  });

  it('ignores a failure that arrives after a later pick', async () => {
    const settings = boot();
    settings.setMode('inkplate');
    settings.setMode('pectin');
    await settle('inkplate', 'error');
    expect(settings.mode()).toBe('pectin');
    await settle('pectin', 'load');
    expect(shown()).toBe('pectin');
  });

  it('goes back to the mode on the page after a failure, then retries', async () => {
    const settings = boot();
    settings.setMode('pectin');
    await settle('pectin', 'load');
    settings.setMode('inkplate');
    await settle('inkplate', 'error');
    expect(settings.mode()).toBe('pectin');
    expect(saved()).toBe('pectin');
    expect(sheets('inkplate')).toHaveLength(0);
    settings.setMode('inkplate');
    expect(sheets('inkplate')).toHaveLength(1);
    await settle('inkplate', 'load');
    expect(settings.mode()).toBe('inkplate');
    expect(shown()).toBe('inkplate');
    expect(saved()).toBe('inkplate');
  });

  it('shares the stylesheet that index.html is still loading', async () => {
    prePaint('inkplate');
    const settings = boot();
    expect(settings.mode()).toBe('inkplate');
    settings.setMode('');
    expect(shown()).toBeNull();
    settings.setMode('inkplate');
    expect(sheets('inkplate')).toHaveLength(1);
    expect(shown()).toBeNull();
    await settle('inkplate', 'load');
    expect(shown()).toBe('inkplate');
    expect(saved()).toBe('inkplate');
  });

  it('returns to the default look when the stylesheet from index.html fails, then retries', async () => {
    prePaint('inkplate');
    const settings = boot();
    await settle('inkplate', 'error');
    expect(settings.mode()).toBe('');
    expect(settings.appliedMode()).toBe('');
    expect(shown()).toBeNull();
    settings.setMode('inkplate');
    await settle('inkplate', 'load');
    expect(shown()).toBe('inkplate');
  });
});

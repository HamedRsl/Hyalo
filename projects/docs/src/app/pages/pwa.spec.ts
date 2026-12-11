import { TestBed } from '@angular/core/testing';
import { HyLocale } from '@hyalo/angular/core';
import PwaPage from './pwa';

const flush = () => new Promise((resolve) => setTimeout(resolve));

async function render(displayMode = 'browser') {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === 'not (display-mode: browser)' && displayMode !== 'browser',
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
  const fixture = TestBed.createComponent(PwaPage);
  document.body.appendChild(fixture.nativeElement);
  await fixture.whenStable();
  const root = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('.pwa-demo')!;
  const button = (label: string) =>
    [...document.querySelectorAll<HTMLButtonElement>('button')].find(
      (candidate) => candidate.textContent?.trim() === label,
    );
  // jsdom runs no CSS animations, so end the dialog's exit animation by hand.
  const answer = async (label: string) => {
    const panel = document.querySelector('.cdk-dialog-container')!;
    button(label)!.click();
    await flush();
    panel.dispatchEvent(new Event('animationend', { bubbles: true }));
    await flush();
    await fixture.whenStable();
  };
  return { fixture, root, button, answer };
}

describe('progressive web app recipe', () => {
  afterEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.querySelectorAll('.cdk-overlay-container').forEach((element) => element.remove());
  });

  it('gives manual install steps where the browser cannot prompt', async () => {
    const { root, button } = await render();
    expect(root.textContent).toContain('Add to Home Screen');
    expect(button('Install app')).toBeUndefined();
  });

  it('offers the held Chromium prompt once and points to the browser menu otherwise', async () => {
    vi.stubGlobal('onbeforeinstallprompt', null);
    const { fixture, root, button } = await render();
    expect(root.textContent).toContain('address bar');
    expect(root.textContent).not.toContain('Safari');

    const prompt = vi.fn(() => Promise.resolve());
    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt });
    window.dispatchEvent(offer);
    await fixture.whenStable();
    expect(offer.defaultPrevented).toBe(true);
    button('Install app')!.click();
    await fixture.whenStable();
    expect(prompt).toHaveBeenCalledOnce();
    expect(button('Install app')).toBeUndefined();
    expect(root.textContent).toContain('address bar');
    expect(root.textContent).not.toContain('Safari');

    window.dispatchEvent(new Event('appinstalled'));
    await fixture.whenStable();
    expect(root.querySelectorAll('hy-status[role="status"]')[1]?.textContent).toContain(
      'Installed',
    );
  });

  it('walks through install with the demo control', async () => {
    const { fixture, root, button } = await render();
    button('Offer install prompt')!.click();
    await fixture.whenStable();
    button('Install app')!.click();
    await flush();
    await fixture.whenStable();
    expect(document.activeElement).toBe(root.querySelector('textarea'));
    expect(button('Offer install prompt')).toBeUndefined();
    expect(root.querySelectorAll('hy-status[role="status"]')[1]?.textContent).toContain(
      'Installed',
    );
  });

  it('reports an app that already runs installed', async () => {
    const { root } = await render('standalone');
    expect(root.textContent).toContain('Installed');
    expect(root.textContent).not.toContain('Add to Home Screen');
  });

  it('follows the browser connection in the announced status and a warning banner', async () => {
    const { fixture, root } = await render();
    const status = root.querySelector('hy-status[role="status"]')!;
    expect(status.textContent).toContain('Online');

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    window.dispatchEvent(new Event('offline'));
    await fixture.whenStable();
    expect(status.textContent).toContain('Offline');
    expect(root.querySelector('hy-alert[data-tone="warning"]')?.textContent).toContain(
      'You are offline',
    );

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    await fixture.whenStable();
    expect(status.textContent).toContain('Online');
    expect(root.querySelector('hy-alert')).toBeNull();
  });

  it('asks before an update reload discards unsaved work', async () => {
    const { fixture, root, button, answer } = await render();
    const note = root.querySelector('textarea')!;
    note.value = 'Call the supplier';
    note.dispatchEvent(new Event('input'));
    button('Ship an update')!.click();
    await fixture.whenStable();
    expect(root.querySelector('hy-alert [role="status"]')?.textContent).toContain(
      'A new version is ready',
    );

    button('Reload')!.click();
    await fixture.whenStable();
    await flush();
    expect(document.querySelector('.cdk-dialog-container')?.textContent).toContain(
      'Reload and lose unsaved changes?',
    );
    await answer('Keep editing');
    expect(document.querySelector('.cdk-dialog-container')).toBeNull();
    expect(note.value).toBe('Call the supplier');
    expect(button('Reload')).toBeDefined();

    button('Reload')!.click();
    await fixture.whenStable();
    await flush();
    await answer('Reload anyway');
    expect(note.value).toBe('');
    expect(document.activeElement).toBe(note);
    expect(button('Reload')).toBeUndefined();
    expect(root.textContent).toContain('Updated to the new version.');
  });

  it('reloads without asking once the work is saved', async () => {
    const { fixture, root, button } = await render();
    const note = root.querySelector('textarea')!;
    note.value = 'Call the supplier';
    note.dispatchEvent(new Event('input'));
    button('Save draft')!.click();
    button('Ship an update')!.click();
    await fixture.whenStable();
    button('Reload')!.click();
    await fixture.whenStable();
    await flush();
    expect(document.querySelector('.cdk-dialog-container')).toBeNull();
    expect(note.value).toBe('Call the supplier');
    expect(document.activeElement).toBe(note);
    expect(root.textContent).toContain('Updated to the new version.');
  });

  it('marks a draft saved only after the device stores it', async () => {
    const { fixture, root, button } = await render();
    const note = root.querySelector('textarea')!;
    note.value = 'Call the supplier';
    note.dispatchEvent(new Event('input'));
    button('Save draft')!.click();
    await fixture.whenStable();
    expect(localStorage.getItem('pwa-example-draft')).toBe('Call the supplier');
    expect(root.textContent).toContain('All changes saved');
  });

  it('keeps a draft unsaved when storage refuses it, so the reload still asks', async () => {
    const { fixture, root, button, answer } = await render();
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage is full', 'QuotaExceededError');
    });
    const note = root.querySelector('textarea')!;
    note.value = 'Call the supplier';
    note.dispatchEvent(new Event('input'));
    button('Save draft')!.click();
    await fixture.whenStable();
    expect(root.textContent).toContain('Could not save on this device');
    expect(root.textContent).not.toContain('All changes saved');

    button('Ship an update')!.click();
    await fixture.whenStable();
    button('Reload')!.click();
    await fixture.whenStable();
    await flush();
    expect(document.querySelector('.cdk-dialog-container')?.textContent).toContain(
      'Reload and lose unsaved changes?',
    );
    await answer('Keep editing');
    expect(note.value).toBe('Call the supplier');
  });

  it('restores the stored draft on startup and treats it as saved', async () => {
    localStorage.setItem('pwa-example-draft', 'Call the supplier');
    const { fixture, root, button } = await render();
    const note = root.querySelector('textarea')!;
    expect(note.value).toBe('Call the supplier');
    expect(root.textContent).toContain('All changes saved');

    button('Ship an update')!.click();
    await fixture.whenStable();
    button('Reload')!.click();
    await fixture.whenStable();
    await flush();
    expect(document.querySelector('.cdk-dialog-container')).toBeNull();
    expect(note.value).toBe('Call the supplier');
  });

  it('starts empty when storage is blocked', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Storage is blocked', 'SecurityError');
    });
    const { root } = await render();
    expect(root.querySelector('textarea')!.value).toBe('');
    expect(root.textContent).toContain('All changes saved');
  });

  it('stops calling the draft saved when another tab replaces it', async () => {
    const { fixture, root, button } = await render();
    const note = root.querySelector('textarea')!;
    note.value = 'Second note';
    note.dispatchEvent(new Event('input'));
    button('Save draft')!.click();
    await fixture.whenStable();
    localStorage.setItem('pwa-example-draft', 'Tab B notes');
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'pwa-example-draft',
        newValue: 'Tab B notes',
        storageArea: localStorage,
      }),
    );
    await fixture.whenStable();
    expect(root.textContent).toContain('Unsaved changes');

    button('Ship an update')!.click();
    await fixture.whenStable();
    button('Reload')!.click();
    await fixture.whenStable();
    await flush();
    expect(document.querySelector('.cdk-dialog-container')?.textContent).toContain(
      'Reload and lose unsaved changes?',
    );
  });

  it('ignores session storage changes', async () => {
    localStorage.setItem('pwa-example-draft', 'Call the supplier');
    const { fixture, root } = await render();
    window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: sessionStorage }));
    await fixture.whenStable();
    expect(root.textContent).toContain('All changes saved');
  });

  it('starts a reloaded page without an earlier save failure', async () => {
    const { fixture, root, button, answer } = await render();
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage is full', 'QuotaExceededError');
    });
    const note = root.querySelector('textarea')!;
    note.value = 'Call the supplier';
    note.dispatchEvent(new Event('input'));
    button('Save draft')!.click();
    await fixture.whenStable();
    setItem.mockRestore();

    button('Ship an update')!.click();
    await fixture.whenStable();
    button('Reload')!.click();
    await fixture.whenStable();
    await flush();
    await answer('Reload anyway');
    note.value = 'fresh';
    note.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(root.textContent).toContain('Unsaved changes');
    expect(root.textContent).not.toContain('Could not save on this device');
  });

  it('announces the save status', async () => {
    const { root } = await render();
    const status = [...root.querySelectorAll('span')].find((span) =>
      span.textContent?.includes('All changes saved'),
    );
    expect(status?.getAttribute('role')).toBe('status');
  });

  it('keeps keyboard focus in the page when the update banner is dismissed', async () => {
    const { fixture, root, button } = await render();
    button('Ship an update')!.click();
    await fixture.whenStable();
    const dismiss = root.querySelector<HTMLButtonElement>('hy-alert button[aria-label]')!;
    dismiss.focus();
    dismiss.click();
    await fixture.whenStable();
    expect(root.querySelector('hy-alert')).toBeNull();
    expect(document.activeElement).toBe(root.querySelector('textarea'));
  });

  it('switches the recipe text to Persian', async () => {
    const { fixture, root } = await render();
    TestBed.inject(HyLocale).setLocale('fa');
    await fixture.whenStable();
    expect(root.querySelector('hy-status')?.textContent).toContain('آنلاین');
    expect(root.textContent).toContain('برخی مرورگرها');
  });
});

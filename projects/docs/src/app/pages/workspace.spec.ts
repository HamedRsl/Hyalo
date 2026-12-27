import { Dialog } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import Page from './workspace';

function shortcut(target: Element, options: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    key: '&',
    code: 'Digit7',
    ctrlKey: true,
    shiftKey: true,
    bubbles: true,
    cancelable: true,
    ...options,
  });
  target.dispatchEvent(event);
  return event;
}

describe('review workspace preview', () => {
  const root = (element: HTMLElement): HTMLElement => element.querySelector('.workspace')!;
  const review = (element: HTMLElement, id: string): HTMLButtonElement =>
    root(element).querySelector('[data-review="' + id + '"]')!;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('preserves selection and a note when resizing and returns focus after closing the sheet', async () => {
    vi.stubGlobal('ResizeObserver', undefined);
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(900);
    const fixture = TestBed.createComponent(Page);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    review(host, 'retention').click();
    await fixture.whenStable();
    const oldNote = root(host).querySelector<HTMLTextAreaElement>('textarea')!;
    oldNote.value = 'Keep for 30 days';
    oldNote.dispatchEvent(new Event('input'));
    oldNote.focus();
    width.mockReturnValue(420);
    window.dispatchEvent(new Event('resize'));
    await fixture.whenStable();
    const row = review(host, 'retention');
    expect(row.getAttribute('aria-current')).toBe('true');
    expect(document.activeElement).toBe(row);
    row.click();
    await fixture.whenStable();
    const panel = document.querySelector<HTMLElement>('hy-bottom-sheet-panel')!;
    expect(panel.querySelector('h2')?.textContent).toBe('Retention policy');
    expect(panel.querySelector<HTMLTextAreaElement>('textarea')?.value).toBe('Keep for 30 days');
    panel.querySelector<HTMLButtonElement>('.close')!.click();
    await vi.waitFor(() => expect(document.querySelector('hy-bottom-sheet-panel')).toBeNull());
    expect(document.activeElement).toBe(row);
  });

  it('uses only active workspace shortcuts and yields to IME, editable controls, dialogs, and native chords', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(900);
    const fixture = TestBed.createComponent(Page);
    await fixture.whenStable();
    const scope = root(fixture.nativeElement);
    const button = scope.querySelector('[data-workspace-commands]')!;
    const editable = scope.querySelector('textarea')!;
    for (const [target, options] of [
      [editable, {}],
      [button, { isComposing: true }],
      [button, { repeat: true }],
      [button, { code: 'KeyW' }],
      [button, { shiftKey: false }],
      [button, { altKey: true }],
    ] as const) {
      expect(shortcut(target, options).defaultPrevented).toBe(false);
    }
    (button as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(TestBed.inject(Dialog).openDialogs.length).toBe(1);
    expect(shortcut(button).defaultPrevented).toBe(false);
    TestBed.inject(Dialog).closeAll();
    expect(shortcut(button).defaultPrevented).toBe(true);
    await fixture.whenStable();
    expect(scope.querySelector('.workspace-toolbar [role="status"]')?.textContent).toBe(
      'Review flagged',
    );
    const selector = scope.querySelector<HTMLSelectElement>('select')!;
    selector.value = '8';
    selector.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(selector.value).toBe('7');
    expect(scope.textContent).toContain('That shortcut already opens Activity.');
    selector.value = '9';
    selector.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(shortcut(button).defaultPrevented).toBe(false);
    expect(
      shortcut(button, { code: 'Digit9', ctrlKey: false, metaKey: true }).defaultPrevented,
    ).toBe(true);
    expect(shortcut(document.body).defaultPrevented).toBe(false);
  });
});

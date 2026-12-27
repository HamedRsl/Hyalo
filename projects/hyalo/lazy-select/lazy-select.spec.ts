import { ApplicationRef, ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { localeMessages, provideHyalo } from '@hyalo/angular/core';
import { HY_SELECT_MESSAGES } from '@hyalo/angular/select';
import { expectNoAxeViolations } from '../src/testing/axe';
import { ɵHyLazySelect, ɵHY_SELECT_LOADER } from './lazy-select';

@Component({
  selector: 'hy-lazy-select-host',
  imports: [ɵHyLazySelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <hy-lazy-select
      [options]="options"
      [value]="value()"
      label="Rows"
      [placeholder]="placeholder()"
      [disabled]="disabled()"
      [onDemand]="onDemand()"
      (valueChange)="chosen.push($event)"
    />
    @if (second()) {
      <hy-lazy-select [options]="options" label="Second" onDemand />
    }
    @if (contained()) {
      <div id="container" tabindex="-1">
        <hy-lazy-select [options]="options" label="Contained" onDemand />
      </div>
    }
    <button type="button" id="elsewhere">Elsewhere</button>
  `,
})
class Host {
  readonly options = [
    { value: 10, label: 'Ten' },
    { value: 20, label: 'Twenty' },
    { value: 30, label: 'Thirty', disabled: true },
  ];
  readonly value = signal<number | null>(null);
  readonly disabled = signal(false);
  readonly onDemand = signal(false);
  readonly placeholder = signal<string | undefined>('Choose');
  readonly second = signal(false);
  readonly contained = signal(false);
  readonly chosen: number[] = [];
}

describe('ɵHyLazySelect', () => {
  let fixture: ComponentFixture<Host>;
  let root: HTMLElement;
  const find = <E extends HTMLElement>(selector: string): E => root.querySelector<E>(selector)!;
  const option = (label: string): HTMLElement =>
    [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((item) =>
      item.textContent?.includes(label),
    )!;
  const key = (target: HTMLElement, name: string): boolean =>
    target.dispatchEvent(
      new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }),
    );
  const pickNative = (native: HTMLSelectElement, index: number): void => {
    native.value = String(index);
    native.dispatchEvent(new Event('change'));
  };

  function render(setup: (host: Host) => void = () => {}): void {
    fixture = TestBed.createComponent(Host);
    root = fixture.nativeElement;
    document.body.append(root);
    setup(fixture.componentInstance);
    fixture.detectChanges();
  }
  /** Holds the code of Select back until the test lets it arrive or fail. */
  function holdLoading(): { arrive: () => Promise<void>; fail: () => Promise<void> } {
    let settle!: (error?: Error) => void;
    const gate = new Promise<void>(
      (resolve, reject) => (settle = (error) => (error ? reject(error) : resolve())),
    );
    TestBed.configureTestingModule({
      providers: [{ provide: ɵHY_SELECT_LOADER, useValue: () => gate }],
    });
    const finish = async (error?: Error): Promise<void> => {
      settle(error);
      await fixture.whenStable();
    };
    return { arrive: () => finish(), fail: () => finish(new Error('offline')) };
  }
  afterEach(() => root.remove());

  it('replaces the native picker with Select and reports choices', async () => {
    render((host) => host.value.set(10));
    await fixture.whenStable();
    expect(find('.stand-in')).toBeNull();
    const trigger = find('.hy-select__trigger');
    expect(trigger.textContent).toContain('Ten');
    trigger.click();
    await fixture.whenStable();
    option('Twenty').click();
    expect(fixture.componentInstance.chosen).toEqual([20]);
  });

  it('offers a working, labelled native picker until Select arrives', async () => {
    const code = holdLoading();
    render((host) => host.value.set(20));
    const native = find<HTMLSelectElement>('select');
    expect(native.getAttribute('aria-label')).toBe('Rows');
    expect(native.querySelector('option[selected]')?.textContent?.trim()).toBe('Twenty');
    expect(find('.text').textContent).toBe('Twenty');
    expect(native.options[2]?.disabled).toBe(true);
    await expectNoAxeViolations(root);
    pickNative(native, 0);
    expect(fixture.componentInstance.chosen).toEqual([10]);
    await code.arrive();
    expect(find('.hy-select__trigger')).not.toBeNull();
  });

  it('keeps a native picker that got focus while the code was loading', async () => {
    const code = holdLoading();
    render();
    const native = find<HTMLSelectElement>('select');
    native.focus();
    await code.arrive();
    expect(document.activeElement).toBe(native);
    expect(find('hy-select')).toBeNull();
    native.blur();
    await fixture.whenStable();
    expect(find('.hy-select__trigger')).not.toBeNull();
  });

  it('keeps a focused native picker when only the window loses focus', async () => {
    const code = holdLoading();
    render();
    const native = find<HTMLSelectElement>('select');
    native.focus();
    await code.arrive();
    // Browsers send blur here, but the picker stays the active element.
    native.dispatchEvent(new FocusEvent('blur'));
    await fixture.whenStable();
    expect(document.activeElement).toBe(native);
    expect(find('hy-select')).toBeNull();
  });

  it('stays a working native picker when Select cannot be loaded', async () => {
    const code = holdLoading();
    render();
    await code.fail();
    pickNative(find<HTMLSelectElement>('select'), 1);
    expect(fixture.componentInstance.chosen).toEqual([20]);
  });

  it('shows the same default text as Select, including text set by the app', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHyalo({
          locale: 'de',
          messages: [localeMessages('de', HY_SELECT_MESSAGES, { placeholder: 'Wählen' })],
        }),
      ],
    });
    const code = holdLoading();
    render((host) => host.placeholder.set(undefined));
    expect(find('.text').textContent).toBe('Wählen');
    await code.arrive();
    expect(find('.hy-select__trigger').textContent?.trim()).toBe('Wählen');
  });

  it.each([
    ['a click', (button: HTMLElement) => button.click()],
    ['ArrowDown', (button: HTMLElement) => key(button, 'ArrowDown')],
  ])('creates Select on demand and opens it with focus after %s', async (_name, use) => {
    render((host) => host.onDemand.set(true));
    await fixture.whenStable();
    expect(find('hy-select')).toBeNull();
    const button = find('[role="combobox"]');
    expect(button.getAttribute('aria-label')).toBe('Rows');
    expect(find('.text').textContent).toBe('Choose');
    await expectNoAxeViolations(root);

    button.focus();
    use(button);
    await fixture.whenStable();
    const trigger = find('.hy-select__trigger');
    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    option('Twenty').click();
    await fixture.whenStable();
    expect(fixture.componentInstance.chosen).toEqual([20]);
    expect(trigger.textContent).toContain('Choose');
  });

  it('withdraws the request when the user moves on, and accepts it again later', async () => {
    const code = holdLoading();
    render((host) => host.onDemand.set(true));
    find('[role="combobox"]').click();
    find('#elsewhere').focus();
    await code.arrive();
    expect(document.activeElement).toBe(find('#elsewhere'));
    expect(find('hy-select')).toBeNull();
    find('#elsewhere').blur();
    find('[role="combobox"]').click();
    await fixture.whenStable();
    expect(find('.hy-select__trigger').getAttribute('aria-expanded')).toBe('true');
  });

  it('withdraws the request on Escape without closing what is around it', async () => {
    const code = holdLoading();
    render((host) => host.onDemand.set(true));
    const outer = vi.fn();
    root.addEventListener('keydown', outer);
    const button = find('[role="combobox"]');
    button.focus();
    key(button, 'Escape');
    expect(outer).toHaveBeenCalledTimes(1);
    button.click();
    key(button, 'Escape');
    expect(outer).toHaveBeenCalledTimes(1);
    await code.arrive();
    expect(document.activeElement).toBe(button);
    expect(find('hy-select')).toBeNull();
  });

  it('opens when a click leaves focus on a container around it', async () => {
    render((host) => host.contained.set(true));
    find('#container').focus();
    find('[aria-label="Contained"]').click();
    await fixture.whenStable();
    expect(find('#container .hy-select__trigger').getAttribute('aria-expanded')).toBe('true');
  });

  it('opens when a container around its shadow root has focus', async () => {
    const outside = document.createElement('div');
    outside.tabIndex = -1;
    const shell = outside.appendChild(document.createElement('div'));
    document.body.append(outside);
    render((host) => host.onDemand.set(true));
    shell.attachShadow({ mode: 'open' }).append(root);
    outside.focus();
    find('[role="combobox"]').click();
    await fixture.whenStable();
    expect(find('.hy-select__trigger').getAttribute('aria-expanded')).toBe('true');
    outside.remove();
  });

  it('opens only the control that was used last', async () => {
    const code = holdLoading();
    render((host) => {
      host.onDemand.set(true);
      host.second.set(true);
    });
    find('[aria-label="Rows"]').click();
    find('[aria-label="Second"]').click();
    await code.arrive();
    const open = [...root.querySelectorAll('[aria-expanded="true"]')];
    expect(open.map((element) => element.getAttribute('aria-label'))).toEqual(['Second']);
    expect(root.querySelectorAll('hy-select')).toHaveLength(1);
  });

  it('keeps focus on the button when loading fails before it is used', async () => {
    const code = holdLoading();
    render((host) => host.onDemand.set(true));
    const button = find('[role="combobox"]');
    button.focus();
    await code.fail();
    expect(document.activeElement).toBe(button);
    button.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(find('select'));
  });

  it('falls back to a native picker whose arrow keys do not run the action', async () => {
    const code = holdLoading();
    render((host) => host.onDemand.set(true));
    const button = find('[role="combobox"]');
    button.focus();
    button.click();
    await code.fail();
    const native = find<HTMLSelectElement>('select');
    expect(document.activeElement).toBe(native);
    expect(native.value).toBe('');

    key(native, 'ArrowDown');
    pickNative(native, 0);
    key(native, 'ArrowDown');
    pickNative(native, 1);
    await fixture.whenStable();
    expect(find('.text').textContent).toBe('Twenty');
    expect(fixture.componentInstance.chosen).toEqual([]);
    key(native, 'Enter');
    await fixture.whenStable();
    expect(fixture.componentInstance.chosen).toEqual([20]);
    expect(native.value).toBe('');
    expect(find('.text').textContent).toBe('Choose');

    pickNative(native, 0);
    native.blur();
    await fixture.whenStable();
    expect(fixture.componentInstance.chosen).toEqual([20]);
    expect(find('.text').textContent).toBe('Choose');

    native.dispatchEvent(new PointerEvent('pointerdown'));
    pickNative(native, 0);
    expect(fixture.componentInstance.chosen).toEqual([20, 10]);
  });

  it.each([
    ['the picker', false],
    ['an activated button', true],
  ])('does not keep the app busy once %s is destroyed while loading', async (_name, onDemand) => {
    const code = holdLoading();
    render((host) => host.onDemand.set(onDemand));
    if (onDemand) find('[role="combobox"]').click();
    const app = TestBed.inject(ApplicationRef);
    let stable = false;
    void app.whenStable().then(() => (stable = true));
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(stable).toBe(false);

    fixture.destroy();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(stable).toBe(true);
    await code.arrive();
    expect(document.querySelector('.hy-select__trigger, [role="listbox"]')).toBeNull();
  });

  it('cannot be used while disabled', async () => {
    render((host) => {
      host.onDemand.set(true);
      host.disabled.set(true);
    });
    find('[role="combobox"]').click();
    await fixture.whenStable();
    expect(find('hy-select')).toBeNull();
  });
});

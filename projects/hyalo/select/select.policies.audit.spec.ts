import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HyFidelity, provideHyalo } from '@hyalo/angular/core';
import { HySelect } from './select';

@Component({
  imports: [HySelect],
  template: `<hy-select
    [options]="options()"
    [canSelectNullable]="nullable()"
    [virtualized]="virtual()"
    [native]="native()"
  />`,
})
class Host {
  readonly nullable = signal(false);
  readonly virtual = signal(false);
  readonly native = signal(false);
  readonly options = signal([
    { key: 'none', value: null as number | null, label: 'None' },
    { value: 1, label: 'One' },
  ]);
}

describe('select policy audit regressions', () => {
  afterEach(() =>
    document.querySelectorAll('.cdk-overlay-container').forEach((node) => node.remove()),
  );
  it('disables rejected nullable choices in both custom and native surfaces', async () => {
    TestBed.inject(HyFidelity).setTier('high');
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const select = fixture.debugElement.children[0]!.componentInstance as HySelect<number | null>;
    select.open();
    await fixture.whenStable();
    expect(document.querySelector('[role="option"]')?.getAttribute('aria-disabled')).toBe('true');
    expect(fixture.nativeElement.querySelector('option[value="string:none"]')).toBeNull();

    const nativeFixture = TestBed.createComponent(Host);
    nativeFixture.componentInstance.native.set(true);
    await nativeFixture.whenStable();
    expect(nativeFixture.nativeElement.querySelector('option[value="string:none"]').disabled).toBe(
      true,
    );
  });
  it('cannot bypass canSelectNullable through the native placeholder or a replayed change', async () => {
    const fixture = TestBed.createComponent(HySelect<number>);
    fixture.componentRef.setInput('options', [
      { value: 1, label: 'One' },
      { value: 2, label: 'Two' },
    ]);
    fixture.componentRef.setInput('native', true);
    fixture.componentRef.setInput('canSelectNullable', false);
    fixture.componentRef.setInput('value', 1);
    await fixture.whenStable();
    const native = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
    const selected = native.value;
    expect(native.options[0]?.disabled).toBe(true);
    native.value = '';
    native.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBe(1);
    expect(native.value).toBe(selected);
  });
  it('keeps the active virtual option keyed across live reorder and prevents a different choice on Enter', async () => {
    TestBed.inject(HyFidelity).setTier('high');
    const fixture = TestBed.createComponent(HySelect<number>);
    fixture.componentRef.setInput('options', [
      { value: 1, label: 'One' },
      { value: 2, label: 'Two' },
    ]);
    fixture.componentRef.setInput('virtualized', true);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelector('[role=combobox]') as HTMLButtonElement;
    const press = async (key: string) => {
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      await fixture.whenStable();
    };
    await press('ArrowDown');
    const active = () =>
      document
        .getElementById(trigger.getAttribute('aria-activedescendant') ?? '')
        ?.textContent?.trim();
    expect(active()).toBe('One');
    fixture.componentRef.setInput('options', [
      { value: 2, label: 'Two' },
      { value: 1, label: 'One' },
    ]);
    await fixture.whenStable();
    expect(active()).toBe('One');
    await press('Enter');
    expect(fixture.componentInstance.value()).toBe(1);
  });
  it('continues from the active virtual option after the list is scrolled away', async () => {
    TestBed.inject(HyFidelity).setTier('high');
    const fixture = TestBed.createComponent(HySelect<number>);
    fixture.componentRef.setInput(
      'options',
      Array.from({ length: 500 }, (_, value) => ({ value, label: 'Option ' + value })),
    );
    fixture.componentRef.setInput('virtualized', true);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelector('[role=combobox]') as HTMLButtonElement;
    const press = async (key: string) => {
      trigger.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      await fixture.whenStable();
    };
    for (let i = 0; i < 4; i++) await press('ArrowDown');
    expect(trigger.getAttribute('aria-activedescendant')).toMatch(/-option-3$/);
    const panel = document.querySelector<HTMLElement>('.hy-select__panel [role=listbox]')!;
    const scroller = panel.closest<HTMLElement>('.hy-select__panel')!;
    for (const element of new Set([panel, scroller])) {
      element.scrollTop = 9000;
      element.dispatchEvent(new Event('scroll'));
    }
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-activedescendant')).toBeNull();
    await press('ArrowDown');
    expect(trigger.getAttribute('aria-activedescendant')).toMatch(/-option-4$/);
    fixture.destroy();
  });
  it('drops a removed virtual active key without selecting another option', async () => {
    const fixture = TestBed.createComponent(HySelect<number>);
    fixture.componentRef.setInput('options', [
      { value: 1, label: 'One' },
      { value: 2, label: 'Two' },
    ]);
    fixture.componentRef.setInput('virtualized', true);
    await fixture.whenStable();
    const trigger = fixture.nativeElement.querySelector('[role=combobox]') as HTMLButtonElement;
    trigger.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-activedescendant')).not.toBeNull();
    fixture.componentRef.setInput('options', [{ value: 2, label: 'Two' }]);
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-activedescendant')).toBeNull();
    trigger.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }),
    );
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBeNull();
  });
  it('inherits scoped component policy defaults while explicit inputs win', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHyalo({
          components: { select: { wrap: false, typeaheadDelay: 80, canSelectNullable: false } },
        }),
      ],
    });
    const fixture = TestBed.createComponent(HySelect<number>);
    fixture.componentRef.setInput('options', [{ value: 1, label: 'One' }]);
    await fixture.whenStable();
    expect(fixture.componentInstance.wrap()).toBe(false);
    expect(fixture.componentInstance.typeaheadDelay()).toBe(80);
    expect(fixture.componentInstance.canSelectNullable()).toBe(false);
    fixture.componentRef.setInput('wrap', true);
    await fixture.whenStable();
    expect(fixture.componentInstance.wrap()).toBe(true);
  });
});

it('treats null and legacy undefined reset choices as the same empty value', async () => {
  const fixture = TestBed.createComponent(HySelect<string | null | undefined>);
  fixture.componentRef.setInput('options', [
    { value: 'steel', label: 'Steel' },
    { value: null, label: 'Unassigned' },
    { value: undefined, label: 'Reset' },
  ]);
  fixture.componentRef.setInput('value', 'steel');
  await fixture.whenStable();
  const control = fixture.componentInstance;
  control.open();
  await fixture.whenStable();
  const reset = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]')).find(
    (option) => option.textContent?.trim() === 'Reset',
  );
  reset?.click();
  await fixture.whenStable();
  expect(control.value()).toBeNull();
  (fixture.nativeElement.querySelector('[role="combobox"]') as HTMLButtonElement).blur();
  fixture.componentRef.setInput('native', true);
  await fixture.whenStable();
  const el: HTMLSelectElement = fixture.nativeElement.querySelector('select');
  el.value = 'object:null';
  el.dispatchEvent(new Event('change', { bubbles: true }));
  expect(control.value()).toBeNull();
  el.value = 'undefined:undefined';
  el.dispatchEvent(new Event('change', { bubbles: true }));
  expect(control.value()).toBeNull();
});

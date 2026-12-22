import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { provideHyalo } from '@hyalo/angular/core';
import { HyCombobox } from './combobox';
import { HyMultiSelect } from '@hyalo/angular/multi-select';

describe('async selection', () => {
  it('renders explicit keys alongside matching implicit values', async () => {
    const fixture = TestBed.createComponent(HyCombobox<string | number>);
    fixture.componentRef.setInput('options', [
      { key: 1, value: 2, label: 'Two' },
      { value: 1, label: 'One' },
      { key: '1', value: '2', label: 'String two' },
      { value: '1', label: 'String one' },
    ]);
    await fixture.whenStable();
    fixture.componentInstance.show();
    await fixture.whenStable();
    expect(document.querySelectorAll('[ngOption]')).toHaveLength(4);
  });

  it('renders bounded virtual suggestions with comparator display and keyboard navigation', async () => {
    const fixture = TestBed.createComponent(HyCombobox<{ id: number }>);
    fixture.componentRef.setInput(
      'options',
      Array.from({ length: 1000 }, (_, id) => ({
        key: String(id),
        value: { id },
        label: 'Duplicate',
      })),
    );
    fixture.componentRef.setInput(
      'compareWith',
      (a: { id: number }, b: { id: number }) => a.id === b.id,
    );
    fixture.componentRef.setInput('displayWith', (value: { id: number }) => `Record ${value.id}`);
    fixture.componentRef.setInput('value', { id: 999 });
    fixture.componentRef.setInput('virtualized', true);
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('Record 999');
    fixture.componentInstance.show();
    await fixture.whenStable();
    expect(document.querySelectorAll('[ngOption]').length).toBeLessThanOrEqual(10);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    await fixture.whenStable();
    expect(document.querySelector('[ngOption][aria-posinset="1000"]')).not.toBeNull();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toEqual({ id: 999 });
    expect(input.value).toBe('Record 999');
  });
  it('does not leave a required multi-selection invalid after selection', async () => {
    const fixture = TestBed.createComponent(HyMultiSelect<string>);
    fixture.componentRef.setInput('required', true);
    fixture.componentRef.setInput('options', [{ value: 'design', label: 'Design' }]);
    await fixture.whenStable();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    expect(input.checkValidity()).toBe(false);
    fixture.componentRef.setInput('value', ['design']);
    await fixture.whenStable();
    expect(input.checkValidity()).toBe(true);
  });
  it('retains selected labels after a remote query is cleared', async () => {
    const fixture = TestBed.createComponent(HyCombobox<string>);
    fixture.componentRef.setInput('loadOptions', async () => [
      { value: 'tehran', label: 'Tehran' },
    ]);
    await fixture.whenStable();
    const buttons = fixture.nativeElement.querySelectorAll(
      'button',
    ) as NodeListOf<HTMLButtonElement>;
    buttons[0]!.click();
    await fixture.whenStable();
    const option = document.querySelector<HTMLElement>('[ngOption]')!;
    option.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toBe('tehran');
    expect((fixture.nativeElement.querySelector('input') as HTMLInputElement).value).toBe('Tehran');
  });
  it('allows consumers to label, hide and observe clearing a committed selection', async () => {
    const fixture = TestBed.createComponent(HyCombobox<string>);
    const component = fixture.componentInstance;
    fixture.componentRef.setInput('clearLabel', 'Remove city');
    fixture.componentRef.setInput('options', [{ value: 'tehran', label: 'Tehran' }]);
    fixture.componentRef.setInput('value', 'tehran');
    fixture.componentRef.setInput('clearable', false);
    const committed: (string | null)[] = [];
    component.valueCommitted.subscribe((value) => committed.push(value));
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('button')).toHaveLength(1);
    fixture.componentRef.setInput('clearable', true);
    await fixture.whenStable();
    const clear = [...root.querySelectorAll('button')].find(
      (button) => button.getAttribute('aria-label') === 'Remove city',
    )!;
    clear.click();
    await fixture.whenStable();
    component.clear();
    expect(committed).toEqual([null]);
    expect(component.value()).toBeNull();
    expect(root.querySelector('input')?.value).toBe('');
    expect(document.activeElement).toBe(root.querySelector('input'));
  });
  it('cancels obsolete requests and never shows stale results', async () => {
    const signals: AbortSignal[] = [];
    const resolves: ((options: readonly { value: string; label: string }[]) => void)[] = [];
    const fixture = TestBed.createComponent(HyCombobox<string>);
    fixture.componentRef.setInput('loadOptions', (_query: string, signal: AbortSignal) => {
      signals.push(signal);
      return new Promise((resolve) => resolves.push(resolve));
    });
    await fixture.whenStable();
    fixture.nativeElement.querySelector('button').click();
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    input.value = 'new';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(signals[0]?.aborted).toBe(true);
    resolves.at(-1)!([{ value: 'new', label: 'New result' }]);
    resolves[0]!([{ value: 'old', label: 'Stale result' }]);
    await fixture.whenStable();
    expect(document.querySelector('.options')?.textContent).toContain('New result');
    expect(document.querySelector('.options')?.textContent).not.toContain('Stale result');
  });
  it('renders removable chips for remote multi-selection', async () => {
    const fixture = TestBed.createComponent(HyMultiSelect<string>);
    fixture.componentRef.setInput('loadOptions', async () => [
      { value: 'design', label: 'Design' },
    ]);
    await fixture.whenStable();
    fixture.nativeElement.querySelector('button').click();
    await fixture.whenStable();
    document.querySelector<HTMLElement>('[ngOption]')!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toEqual(['design']);
    const chip: HTMLButtonElement = fixture.nativeElement.querySelector(
      '[aria-label="Remove Design"]',
    );
    expect(chip).not.toBeNull();
    chip.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toEqual([]);
  });
});

describe('combobox localization', () => {
  it('uses Persian text for the fa locale and keeps explicit labels', async () => {
    const fixture = TestBed.createComponent(HyCombobox<string>);
    fixture.componentRef.setInput('locale', 'fa');
    fixture.componentRef.setInput('options', [{ value: 'tehran', label: 'تهران' }]);
    fixture.componentRef.setInput('value', 'tehran');
    fixture.componentRef.setInput('labels', { showOptions: 'باز کردن فهرست' });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector('input')!;
    expect(input.placeholder).toBe('جست‌وجوی گزینه‌ها');
    expect(element.querySelector('[aria-label="باز کردن فهرست"]')).not.toBeNull();
    expect(element.querySelector('[aria-label="پاک کردن انتخاب"]')).not.toBeNull();
    fixture.componentRef.setInput('placeholder', 'نام شهر');
    await fixture.whenStable();
    expect(input.placeholder).toBe('نام شهر');
  });

  it('falls back to English and keeps searching for a blank configured locale', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: '' })] });
    const fixture = TestBed.createComponent(HyCombobox<string>);
    fixture.componentRef.setInput('options', [{ value: 'tehran', label: 'Tehran' }]);
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    expect(input.placeholder).toBe('Search options');
    input.value = 'teh';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.componentInstance.show();
    await fixture.whenStable();
    expect(
      [...document.querySelectorAll('[ngOption]')].map((option) => option.textContent!.trim()),
    ).toEqual(['Tehran']);
  });

  it('lets an explicit locale input win over the Hyalo locale', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa' })] });
    const fixture = TestBed.createComponent(HyCombobox<string>);
    fixture.componentRef.setInput('options', [{ value: 'a', label: 'A' }]);
    fixture.componentRef.setInput('locale', 'en');
    await fixture.whenStable();
    expect((fixture.nativeElement.querySelector('input') as HTMLInputElement).placeholder).toBe(
      'Search options',
    );
  });

  it.each(['combobox', 'multi-select'])(
    'finds İstanbul for the query istanbul under a Turkish locale (%s)',
    async (kind) => {
      TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'tr-TR' })] });
      const fixture =
        kind === 'combobox'
          ? TestBed.createComponent(HyCombobox<string>)
          : TestBed.createComponent(HyMultiSelect<string>);
      fixture.componentRef.setInput('options', [
        { value: 'ist', label: 'İstanbul' },
        { value: 'ank', label: 'Ankara' },
      ]);
      await fixture.whenStable();
      const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
      input.value = 'istanbul';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.componentInstance.show();
      await fixture.whenStable();
      const options = [...document.querySelectorAll('[ngOption]')].map((option) =>
        option.textContent!.trim(),
      );
      expect(options).toEqual(['İstanbul']);
    },
  );
});

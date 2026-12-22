import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HyFidelity } from '@hyalo/angular/core';
import { HySelect } from './select';

describe('HySelect large option work', () => {
  const size = 2048;

  async function setup() {
    TestBed.inject(HyFidelity).setTier('high');
    const fixture = TestBed.createComponent(HySelect<number>);
    const display = vi.fn((value: number) => 'Choice ' + value);
    const compare = vi.fn((a: number, b: number) => a === b);
    fixture.componentRef.setInput(
      'options',
      Array.from({ length: size }, (_, value) => ({ value, label: String(value) })),
    );
    fixture.componentRef.setInput('virtualized', true);
    fixture.componentRef.setInput('displayWith', display);
    fixture.componentRef.setInput('compareWith', compare);
    fixture.componentRef.setInput('value', 0);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    return { fixture, host, display, compare };
  }

  it('does not retain all platform options once enhanced, or invoke its comparator for every hidden option', async () => {
    const { fixture, host, compare } = await setup();
    compare.mockClear();
    fixture.componentRef.setInput('value', 1);
    await fixture.whenStable();
    expect([host.querySelectorAll('select option').length, compare.mock.calls.length]).toEqual([
      1, 2,
    ]);
    expect(host.querySelector('[role=combobox]')!.textContent).toContain('Choice 1');
  });

  it('does not repeatedly normalize every option when searching by keyboard', async () => {
    const { fixture, host, display } = await setup();
    const trigger = host.querySelector<HTMLButtonElement>('[role=combobox]')!;
    const press = async () => {
      trigger.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'z', bubbles: true, cancelable: true }),
      );
      await fixture.whenStable();
    };
    await press();
    display.mockClear();
    await press();
    expect(display.mock.calls.length).toBe(0);
  });

  it('updates the normalized cache when formatting or options change', async () => {
    const { fixture, host } = await setup();
    const trigger = host.querySelector<HTMLButtonElement>('[role=combobox]')!;
    async function press(key: string, timeStamp: number) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      Object.defineProperty(event, 'timeStamp', { value: timeStamp });
      trigger.dispatchEvent(event);
      await fixture.whenStable();
    }

    await press('z', 1);
    expect(trigger.getAttribute('aria-activedescendant')).toBeNull();

    const format = signal(false);
    fixture.componentRef.setInput('displayWith', (value: number) =>
      value === 1 && format() ? 'Zèbre' : 'Choice ' + value,
    );
    await press('z', 2000);
    expect(trigger.getAttribute('aria-activedescendant')).toBeNull();
    format.set(true);
    await press('z', 4000);
    expect(trigger.getAttribute('aria-activedescendant')).toMatch(/-option-1$/);

    fixture.componentRef.setInput('displayWith', undefined);
    fixture.componentRef.setInput('options', [
      { value: 0, label: 'Zero' },
      { value: 1, label: 'One' },
      { value: 2, label: 'كابل' },
    ]);
    fixture.componentRef.setInput('locale', 'fa');
    await fixture.whenStable();
    await press('ک', 6000);
    expect(trigger.getAttribute('aria-activedescendant')).toMatch(/-option-2$/);
  });

  it('keeps strict identity and the first matching option, without treating NaN as equal', async () => {
    const fixture = TestBed.createComponent(HySelect<number>);
    fixture.componentRef.setInput('options', [
      { value: 1, key: 'first', label: 'First' },
      { value: 1, key: 'second', label: 'Second' },
      { value: NaN, key: 'nan', label: 'NaN option' },
    ]);
    fixture.componentRef.setInput('value', 1);
    fixture.componentRef.setInput('placeholder', 'Pick a value');
    await fixture.whenStable();
    const trigger = (fixture.nativeElement as HTMLElement).querySelector('[role=combobox]')!;
    expect(trigger.textContent).toContain('First');
    fixture.componentRef.setInput('value', NaN);
    await fixture.whenStable();
    expect(trigger.textContent).toContain('Pick a value');
    fixture.componentRef.setInput('compareWith', Object.is);
    await fixture.whenStable();
    expect(trigger.textContent).toContain('NaN option');
  });
});

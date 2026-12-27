import { ApplicationRef, ErrorHandler, type Type } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { HyCommand } from '@hyalo/angular/command';
import { HyMultiSelect } from '@hyalo/angular/multi-select';
import { HySelect } from '@hyalo/angular/select';
import { HyCombobox } from './combobox';

const options = ['a', 'b', 'c', 'd'].map((value) => ({ value, label: value.toUpperCase() }));

function press(combobox: HTMLElement, key: string): void {
  combobox.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

/** Without a pause, all keys arrive before the next render. */
async function type(combobox: HTMLElement, keys: string[], pause: boolean): Promise<void> {
  for (const key of keys) {
    press(combobox, key);
    if (pause) await TestBed.inject(ApplicationRef).whenStable();
  }
  await TestBed.inject(ApplicationRef).whenStable();
}

async function render<C>(component: Type<C>): Promise<ComponentFixture<C>> {
  const fixture = TestBed.createComponent(component);
  document.body.append(fixture.nativeElement);
  fixture.componentRef.setInput('options', options);
  await fixture.whenStable();
  return fixture;
}

describe('keys pressed faster than the app renders', () => {
  const cases = [
    { keys: ['ArrowDown', 'Enter'], pause: true },
    { keys: ['ArrowDown', 'Enter'], pause: false },
    { keys: ['ArrowDown', 'ArrowDown', 'Enter'], pause: true },
    { keys: ['ArrowDown', 'ArrowDown', 'Enter'], pause: false },
  ];
  const expected = (keys: string[]): string => options[keys.length - 1]!.value;

  afterEach(() =>
    document.querySelectorAll('.cdk-overlay-container').forEach((element) => element.remove()),
  );

  it.each(cases)('Select picks the option reached by $keys, pause: $pause', async (use) => {
    const fixture = await render(HySelect<string>);
    fixture.componentRef.setInput('value', 'a');
    fixture.componentInstance.open();
    await fixture.whenStable();
    await type(fixture.nativeElement.querySelector('[role="combobox"]'), use.keys, use.pause);
    expect(fixture.componentInstance.value()).toBe(expected(use.keys));
    fixture.destroy();
  });

  it.each(cases)('Combobox picks the option reached by $keys, pause: $pause', async (use) => {
    const fixture = await render(HyCombobox<string>);
    fixture.componentInstance.show();
    await fixture.whenStable();
    await type(fixture.nativeElement.querySelector('input'), use.keys, use.pause);
    expect(fixture.componentInstance.value()).toBe(expected(use.keys));
    fixture.destroy();
  });

  it.each(cases)('Multi-select picks the option reached by $keys, pause: $pause', async (use) => {
    const fixture = await render(HyMultiSelect<string>);
    fixture.componentInstance.show();
    await fixture.whenStable();
    await type(fixture.nativeElement.querySelector('input'), use.keys, use.pause);
    expect(fixture.componentInstance.value()).toEqual([expected(use.keys)]);
    fixture.destroy();
  });

  it.each(cases)('Command runs the item reached by $keys, pause: $pause', async (use) => {
    const ref = TestBed.inject(HyCommand).open({
      items: options.map(({ value, label }) => ({ id: value, label, value })),
    });
    const closed = vi.fn();
    ref.closed.subscribe(closed);
    await TestBed.inject(ApplicationRef).whenStable();
    await type(document.querySelector('hy-command-panel input')!, use.keys, use.pause);
    expect(closed).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ value: expected(use.keys) }),
    );
  });

  it('reports an error of an early render to the app and still handles the key', async () => {
    const handleError = vi.fn();
    TestBed.configureTestingModule({
      providers: [{ provide: ErrorHandler, useValue: { handleError } }],
    });
    const fixture = await render(HySelect<string>);
    fixture.componentRef.setInput('value', 'a');
    fixture.componentInstance.open();
    await fixture.whenStable();
    const app = TestBed.inject(ApplicationRef);
    const tick = app.tick.bind(app);
    const failure = new Error('consumer effect failed');
    vi.spyOn(app, 'tick').mockImplementationOnce(() => {
      tick();
      throw failure;
    });
    await type(
      fixture.nativeElement.querySelector('[role="combobox"]'),
      ['ArrowDown', 'Enter'],
      false,
    );
    expect(handleError).toHaveBeenCalledExactlyOnceWith(failure);
    expect(fixture.componentInstance.value()).toBe('b');
    fixture.destroy();
  });
});

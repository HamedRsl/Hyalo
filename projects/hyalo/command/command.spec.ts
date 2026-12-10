import { TestBed } from '@angular/core/testing';
import { ApplicationRef } from '@angular/core';
import { HyLocale, localeMessages, provideHyalo } from '@hyalo/angular/core';
import { firstValueFrom } from 'rxjs';
import { HY_COMMAND_MESSAGES, HyCommand } from './command';
import { expectNoAxeViolations } from '../src/testing/axe';
describe('HyCommand', () => {
  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((el) => el.remove()));
  it('uses the app pack for the dialog name and result announcements', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHyalo({
          locale: 'de-AT',
          messages: [
            localeMessages('de', HY_COMMAND_MESSAGES, {
              palette: 'Befehlspalette',
              results: (count, digits) => `${digits.format(count)} Treffer`,
            }),
          ],
        }),
      ],
    });
    const ref = TestBed.inject(HyCommand).open({
      items: [{ id: 'one', label: 'Berichte', value: 1 }],
      labels: { search: 'Berichte suchen' },
    });
    await TestBed.inject(ApplicationRef).whenStable();
    const panel = document.querySelector('hy-command-panel')!;
    expect(panel.closest('[role="dialog"]')?.getAttribute('aria-label')).toBe('Befehlspalette');
    expect(panel.querySelector('input')?.getAttribute('aria-label')).toBe('Berichte suchen');
    expect(panel.querySelector('[role="status"]')?.textContent?.trim()).toBe('1 Treffer');
    TestBed.inject(HyLocale).setLocale('en');
    await TestBed.inject(ApplicationRef).whenStable();
    expect(panel.closest('[role="dialog"]')?.getAttribute('aria-label')).toBe('Command palette');
    ref.close();
  });
  it('filters normalized text, skips disabled options, and returns typed values from the keyboard', async () => {
    const ref = TestBed.inject(HyCommand).open({
      label: 'Workspace commands',
      items: [
        { id: 'blocked', label: 'Blocked', value: 0, disabled: true },
        { id: 'one', label: 'Café', keywords: ['كیف'], value: 1 },
        { id: 'two', label: 'Reports', value: 2 },
      ],
    });
    await TestBed.inject((await import('@angular/core')).ApplicationRef).whenStable();
    const pane = document.querySelector('hy-command-panel')!;
    const input = pane.querySelector('input')!;
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', keyCode: 40, bubbles: true }),
    );
    TestBed.tick();
    const activeId = input.getAttribute('aria-activedescendant');
    expect(activeId).toBeTruthy();
    const active = document.getElementById(activeId!);
    expect(active?.textContent).toContain('Café');
    expect(active?.getAttribute('aria-disabled')).not.toBe('true');
    const result = firstValueFrom(ref.closed);
    input.value = 'cafe';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    TestBed.tick();
    expect(pane.querySelectorAll('[role=option]').length).toBe(1);
    await expectNoAxeViolations(pane);
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
    expect((await result)?.value).toBe(1);
  });
  it('closes on the first click after the search input loses focus', async () => {
    const ref = TestBed.inject(HyCommand).open({
      items: [{ id: 'one', label: 'Reports', value: 1 }],
    });
    await TestBed.inject((await import('@angular/core')).ApplicationRef).whenStable();
    const pane = document.querySelector('hy-command-panel')!;
    const input = pane.querySelector('input')!;
    const button = pane.querySelector('button')!;
    const result = firstValueFrom(ref.closed);
    input.focus();
    button.focus();
    TestBed.tick();
    expect(pane.querySelectorAll('[role=option]').length).toBe(1);
    button.click();
    expect(await result).toBeUndefined();
    expect(document.querySelector('hy-command-panel')).toBeNull();
  });

  it('caps rendered results and closes immediately on Escape', async () => {
    const ref = TestBed.inject(HyCommand).open({
      items: Array.from({ length: 100 }, (_, i) => ({
        id: String(i),
        label: 'Page ' + i,
        value: i,
      })),
    });
    TestBed.tick();
    const pane = document.querySelector('hy-command-panel')!;
    expect(pane.querySelectorAll('[role=option]').length).toBe(50);
    const result = firstValueFrom(ref.closed);
    pane
      .querySelector('input')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
    expect(await result).toBeUndefined();
  });
});

describe('HyCommand localization', () => {
  afterEach(() => document.querySelectorAll('.cdk-overlay-container').forEach((el) => el.remove()));
  const open = async (config: Parameters<HyCommand['open']>[0]) => {
    TestBed.inject(HyCommand).open(config);
    await TestBed.inject(ApplicationRef).whenStable();
    return document.querySelector('hy-command-panel')!;
  };
  const items = [
    { id: 'one', label: 'Reports', value: 1, children: [{ id: 'two', label: 'Sales', value: 2 }] },
  ];

  it('keeps the English text by default', async () => {
    const pane = await open({ items });
    const input = pane.querySelector('input')!;
    expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe(
      'Command palette',
    );
    expect(input.getAttribute('aria-label')).toBe('Command search');
    expect(input.placeholder).toBe('Search pages and actions');
    expect(pane.querySelector('[role="listbox"]')?.getAttribute('aria-label')).toBe('Commands');
    expect(pane.querySelector('[aria-label="Close command palette"]')).not.toBeNull();
    expect(pane.querySelector('.status')?.textContent?.trim()).toBe('1 results');
  });

  it('uses Persian text for the fa locale and keeps text set in the config', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa' })] });
    const pane = await open({ items, labels: { close: 'بستن' }, placeholder: 'چه می‌خواهید؟' });
    const input = pane.querySelector('input')!;
    expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe(
      'فهرست فرمان‌ها',
    );
    expect(input.getAttribute('aria-label')).toBe('جست‌وجوی فرمان');
    expect(input.placeholder).toBe('چه می‌خواهید؟');
    expect(pane.querySelector('[aria-label="بستن"]')).not.toBeNull();
    expect(pane.querySelector('.status')?.textContent?.trim()).toBe('۱ نتیجه');
    pane.querySelector<HTMLElement>('[role="option"]')!.click();
    TestBed.tick();
    expect(pane.querySelector('.search button')?.textContent?.trim()).toBe('بازگشت');
    input.value = 'zzz';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    TestBed.tick();
    expect(pane.querySelector('.status')?.textContent?.trim()).toBe('فرمانی پیدا نشد');
  });

  it.each(['', 'not a locale!'])(
    'names the dialog, search box and list with a custom label, and falls back to English for the locale %j',
    async (locale) => {
      TestBed.configureTestingModule({ providers: [provideHyalo({ locale })] });
      const pane = await open({ items, label: 'Workspace', locale });
      expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe(
        'Workspace',
      );
      expect(pane.querySelector('input')?.getAttribute('aria-label')).toBe('Workspace');
      expect(pane.querySelector('[role="listbox"]')?.getAttribute('aria-label')).toBe('Workspace');
      expect(pane.querySelector('input')?.placeholder).toBe('Search pages and actions');
    },
  );
  it('renames the open dialog and its parts when the locale changes', async () => {
    const pane = await open({ items });
    TestBed.inject(HyLocale).setLocale('fa');
    await TestBed.inject(ApplicationRef).whenStable();
    expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe(
      'فهرست فرمان‌ها',
    );
    expect(pane.querySelector('input')?.getAttribute('aria-label')).toBe('جست‌وجوی فرمان');
  });

  it('keeps the built-in text for labels that are undefined', async () => {
    const pane = await open({ items, labels: { results: undefined, search: undefined } });
    expect(pane.querySelector('input')?.getAttribute('aria-label')).toBe('Command search');
    expect(pane.querySelector('.status')?.textContent?.trim()).toBe('1 results');
  });

  it('uses the digits of the chosen locale in the status', async () => {
    const pane = await open({ items, locale: 'fa-u-nu-latn' });
    expect(pane.querySelector('.status')?.textContent?.trim()).toBe('1 نتیجه');
  });

  it('lets labels name one part while label names the rest', async () => {
    const pane = await open({ items, label: 'Workspace', labels: { search: 'Find a command' } });
    expect(pane.querySelector('input')?.getAttribute('aria-label')).toBe('Find a command');
    expect(pane.querySelector('[role="listbox"]')?.getAttribute('aria-label')).toBe('Workspace');
    expect(document.querySelector('[role="dialog"]')?.getAttribute('aria-label')).toBe('Workspace');
  });
});

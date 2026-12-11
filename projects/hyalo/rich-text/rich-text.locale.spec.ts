import { ApplicationRef, ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Editor } from '@tiptap/core';
import { HyLocale, localeMessages, provideHyalo } from '@hyalo/angular/core';
import {
  HyRichText,
  HY_RICH_TEXT_COMMAND_MESSAGES,
  HY_RICH_TEXT_LOADER,
  HY_RICH_TEXT_MESSAGES,
} from './rich-text';
import type { createEditor } from './engine';

const pending = () => new Promise<never>(() => undefined);
const render = async (
  inputs: Record<string, unknown>,
  loader: () => Promise<unknown> = pending,
) => {
  TestBed.configureTestingModule({
    providers: [{ provide: HY_RICH_TEXT_LOADER, useValue: loader }],
  });
  const fixture = TestBed.createComponent(HyRichText);
  for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
  await fixture.whenStable();
  await Promise.resolve();
  await fixture.whenStable();
  const root = fixture.nativeElement as HTMLElement;
  return {
    root,
    buttons: [...root.querySelectorAll('.toolbar button')].map((button) =>
      button.getAttribute('aria-label'),
    ),
  };
};

describe('rich text localization', () => {
  it('overrides a toolbar command independently of editor and counter text', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHyalo({
          locale: 'de',
          messages: [
            localeMessages('de', HY_RICH_TEXT_COMMAND_MESSAGES, { bold: 'Fett' }),
            localeMessages('de', HY_RICH_TEXT_MESSAGES, {
              placeholder: 'Text eingeben',
              characters: (count, _limit, digits) => `${digits.format(count)} Zeichen`,
            }),
          ],
        }),
      ],
    });
    const { root, buttons } = await render({
      characterLimit: 100,
      placeholder: 'Nachricht eingeben',
    });
    expect(buttons.slice(0, 2)).toEqual(['Fett', 'Italic']);
    expect(root.querySelector('.fallback')?.textContent).toBe('Nachricht eingeben');
    expect(root.querySelector('.count')?.textContent).toBe('0 Zeichen');
  });
  it('keeps the English text by default', async () => {
    const { root, buttons } = await render({ characterLimit: 100 });
    expect(buttons.slice(0, 2)).toEqual(['Bold', 'Italic']);
    expect(buttons.at(-1)).toBe('Link');
    expect(root.querySelector('.toolbar')?.getAttribute('aria-label')).toBe('Text formatting');
    expect(root.querySelector('[role="status"]')?.textContent).toBe('Loading editor');
    expect(root.querySelector('.fallback')?.textContent).toBe('Write something');
    expect(root.querySelector('.count')?.textContent).toBe('0 characters / 100');
  });

  it('uses Persian text for the fa locale', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa' })] });
    const { root, buttons } = await render({ characterLimit: 100 });
    expect(buttons.slice(0, 2)).toEqual(['پررنگ', 'کج']);
    expect(buttons.at(-1)).toBe('پیوند');
    expect(root.querySelector('.toolbar')?.getAttribute('aria-label')).toBe('قالب‌بندی متن');
    expect(root.querySelector('[role="status"]')?.textContent).toBe('در حال بارگیری ویرایشگر');
    expect(root.querySelector('.fallback')?.textContent).toBe('چیزی بنویسید');
    expect(root.querySelector('.count')?.textContent).toBe('۰ نویسه / ۱۰۰');
  });

  it('lets the toolbar, placeholder and labels inputs win', async () => {
    const { root, buttons } = await render({
      locale: 'fa',
      toolbar: [{ command: 'bold', label: 'B' }],
      placeholder: 'یادداشت',
      labels: { link: 'لینک' },
    });
    expect(buttons).toEqual(['B', 'لینک']);
    expect(root.querySelector('.fallback')?.textContent).toBe('یادداشت');
  });

  it('localizes the load error and its retry button', async () => {
    const { root } = await render({ locale: 'fa' }, () => Promise.reject(new Error('offline')));
    const alert = root.querySelector('[role="alert"]')!;
    expect(alert.textContent?.trim()).toBe('ویرایشگر بارگیری نشد.');
    expect(alert.querySelector('button')?.getAttribute('aria-label')).toBe('تلاش دوباره');
  });

  it('names an unlabelled editor in the locale', async () => {
    const attributes: Record<string, string>[] = [];
    const editor = {
      getText: () => '',
      isEmpty: true,
      setEditable: () => undefined,
      setOptions: (options: { editorProps?: { attributes?: Record<string, string> } }) => {
        if (options.editorProps?.attributes) attributes.push(options.editorProps.attributes);
      },
      commands: { setContent: () => true },
      destroy: () => undefined,
      isActive: () => false,
      can: () => ({ undo: () => false, redo: () => false }),
    };
    await render({ locale: 'fa' }, async () => ({
      createEditor: (_element: HTMLElement, options: Parameters<typeof createEditor>[1]) => {
        attributes.push(options.editor.editorProps?.attributes as Record<string, string>);
        return editor as unknown as Editor;
      },
    }));
    expect(attributes.length).toBeGreaterThan(0);
    expect(attributes.every((item) => item['aria-label'] === 'ویرایشگر متن')).toBe(true);
  });

  it('falls back to English for a blank locale', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: '' })] });
    const { buttons } = await render({});
    expect(buttons[0]).toBe('Bold');
  });

  it('localizes the link editor and the invalid address message', async () => {
    const editor = {
      getText: () => '',
      isEmpty: true,
      setEditable: () => undefined,
      setOptions: () => undefined,
      getAttributes: () => ({}),
      commands: { setContent: () => true, setLink: () => true },
      destroy: () => undefined,
      isActive: () => false,
      can: () => ({ undo: () => false, redo: () => false }),
    };
    const { root } = await render({ locale: 'fa' }, async () => ({
      createEditor: () => editor as unknown as Editor,
    }));
    const link = root.querySelector<HTMLButtonElement>('.toolbar button[aria-label="پیوند"]')!;
    expect(link.title).toBe('پیوند');
    link.click();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(root.querySelector('label')?.textContent?.trim()).toBe('نشانی پیوند');
    const apply = root.querySelector<HTMLButtonElement>('[aria-label="اعمال"]')!;
    expect(apply.title).toBe('اعمال');
    expect(root.querySelector('[aria-label="لغو"]')?.getAttribute('title')).toBe('لغو');
    const input = root.querySelector<HTMLInputElement>('input[type="url"]')!;
    input.value = 'javascript:alert(1)';
    input.dispatchEvent(new Event('input'));
    apply.click();
    await TestBed.inject(ApplicationRef).whenStable();
    expect(root.querySelector('[role="alert"]')?.textContent).toBe(
      'یک نشانی کامل با HTTP یا HTTPS وارد کنید. پیوند نشانی mailto و tel را هم می‌پذیرد.',
    );
  });

  it('uses the digits of the chosen locale in the counter', async () => {
    const { root } = await render({ locale: 'fa-u-nu-latn', characterLimit: 1200 });
    expect(root.querySelector('.count')?.textContent).toBe('0 نویسه / 1,200');
  });

  it('keeps the built-in text when the labels object is missing', async () => {
    const { buttons } = await render({ labels: undefined });
    expect(buttons.at(-1)).toBe('Link');
  });

  it('does not reconfigure the editor for an equal labels object', async () => {
    let configured = 0;
    const editor = {
      getText: () => '',
      isEmpty: true,
      storage: {},
      setEditable: () => undefined,
      setOptions: () => configured++,
      commands: { setContent: () => true },
      destroy: () => undefined,
      isActive: () => false,
      can: () => ({ undo: () => false, redo: () => false }),
    };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: HY_RICH_TEXT_LOADER,
          useValue: async () => ({ createEditor: () => editor as unknown as Editor }),
        },
      ],
    });
    const fixture = TestBed.createComponent(HyRichText);
    await fixture.whenStable();
    await vi.waitFor(() => expect(configured).toBeGreaterThan(0));
    const before = configured;
    for (let i = 0; i < 3; i++) {
      fixture.componentRef.setInput('labels', { link: 'L' });
      await fixture.whenStable();
    }
    expect(configured).toBe(before);
  });

  it('keeps the built-in text for a label that is undefined', async () => {
    const { buttons } = await render({ labels: { link: undefined } });
    expect(buttons.at(-1)).toBe('Link');
  });

  it('rebuilds an editor from a custom loader to show a new placeholder', async () => {
    const created: string[] = [];
    const editor = {
      getText: () => '',
      isEmpty: true,
      storage: {},
      setEditable: () => undefined,
      setOptions: () => undefined,
      commands: { setContent: () => true },
      destroy: () => undefined,
      isActive: () => false,
      can: () => ({ undo: () => false, redo: () => false }),
    };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: HY_RICH_TEXT_LOADER,
          useValue: async () => ({
            createEditor: (_element: HTMLElement, options: Parameters<typeof createEditor>[1]) => {
              created.push(options.placeholder);
              return editor as unknown as Editor;
            },
          }),
        },
      ],
    });
    const fixture = TestBed.createComponent(HyRichText);
    await fixture.whenStable();
    await vi.waitFor(() => expect(created).toEqual(['Write something']));
    fixture.componentRef.setInput('placeholder', 'Notes here');
    await fixture.whenStable();
    await vi.waitFor(() => expect(created).toEqual(['Write something', 'Notes here']));
  });

  it.each([
    ['with an empty storage', { storage: {} }],
    ['without a storage', {}],
  ])(
    'keeps an editor from a custom loader %s when only the locale changes',
    async (_name, extra) => {
      const created: string[] = [];
      const handleError = vi.fn();
      const editor = {
        ...extra,
        getText: () => '',
        isEmpty: true,
        setEditable: () => undefined,
        setOptions: () => undefined,
        commands: { setContent: () => true },
        destroy: () => undefined,
        isActive: () => false,
        can: () => ({ undo: () => false, redo: () => false }),
      };
      TestBed.configureTestingModule({
        providers: [
          { provide: ErrorHandler, useValue: { handleError } },
          {
            provide: HY_RICH_TEXT_LOADER,
            useValue: async () => ({
              createEditor: (
                _element: HTMLElement,
                options: Parameters<typeof createEditor>[1],
              ) => {
                created.push(options.placeholder);
                return editor as unknown as Editor;
              },
            }),
          },
        ],
      });
      const fixture = TestBed.createComponent(HyRichText);
      await fixture.whenStable();
      await vi.waitFor(() => expect(created).toEqual(['Write something']));
      TestBed.inject(HyLocale).setLocale('fa');
      await fixture.whenStable();
      await new Promise((resolve) => setTimeout(resolve));
      expect(created).toEqual(['Write something']);
      fixture.componentRef.setInput('placeholder', 'Notes here');
      await fixture.whenStable();
      await vi.waitFor(() => expect(created).toEqual(['Write something', 'Notes here']));
      expect(handleError).not.toHaveBeenCalled();
    },
  );

  it('isolates only the Persian counter and renames the toolbar when labels change', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: HY_RICH_TEXT_LOADER, useValue: pending }],
    });
    const fixture = TestBed.createComponent(HyRichText);
    fixture.componentRef.setInput('characterLimit', 10);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.count bdi')).toBeNull();
    fixture.componentRef.setInput('labels', { toolbar: 'Formatting' });
    fixture.componentRef.setInput('locale', 'fa');
    await fixture.whenStable();
    expect(root.querySelector('.count bdi')?.textContent).toBe('۰ نویسه / ۱۰');
    expect(root.querySelector('.toolbar')?.getAttribute('aria-label')).toBe('Formatting');
  });

  describe('with the real editor', () => {
    // Loading the editor engine can be slow when the whole suite runs, so it is loaded once up front.
    beforeAll(() => import('./engine'), 30_000);

    const start = async () => {
      TestBed.configureTestingModule({
        providers: [{ provide: HY_RICH_TEXT_LOADER, useValue: () => import('./engine') }],
      });
      const fixture = TestBed.createComponent(HyRichText);
      const created: Editor[] = [];
      fixture.componentInstance.initialized.subscribe((editor) => created.push(editor));
      fixture.componentRef.setInput('label', 'Notes');
      await fixture.whenStable();
      await vi.waitFor(() => expect(created).toHaveLength(1), { timeout: 10_000 });
      return { fixture, created, root: fixture.nativeElement as HTMLElement };
    };
    const placeholderOf = (root: HTMLElement) =>
      root.querySelector('[data-placeholder]')?.getAttribute('data-placeholder');

    it('keeps the editor, selection and undo history when the locale changes', async () => {
      const { fixture, created } = await start();
      const editor = created[0]!;
      editor.commands.insertContent('Hello');
      editor.commands.setTextSelection(3);
      TestBed.inject(HyLocale).setLocale('fa');
      await fixture.whenStable();
      expect(created).toHaveLength(1);
      expect(editor.isDestroyed).toBe(false);
      expect(editor.state.selection.from).toBe(3);
      editor.commands.undo();
      expect(editor.getText()).toBe('');
    });

    it('updates the placeholder of the running editor', async () => {
      const { fixture, created, root } = await start();
      expect(placeholderOf(root)).toBe('Write something');
      TestBed.inject(HyLocale).setLocale('fa');
      await fixture.whenStable();
      expect(placeholderOf(root)).toBe('چیزی بنویسید');
      fixture.componentRef.setInput('placeholder', 'Notes here');
      await fixture.whenStable();
      expect(placeholderOf(root)).toBe('Notes here');
      expect(created).toHaveLength(1);
    });
  });
});

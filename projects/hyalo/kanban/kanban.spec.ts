import { HyLocale, localeMessages, provideHyalo } from '@hyalo/angular/core';
import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HY_KANBAN_MESSAGES, HyKanban, moveHyKanbanCard } from './kanban';
const columns = [
  {
    id: 'todo',
    label: 'Todo',
    cards: [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
    ],
  },
  { id: 'done', label: 'Done', limit: 1, cards: [] },
];
describe('Kanban moves', () => {
  it('moves immutable cards and enforces WIP, disabled, and index constraints', () => {
    const next = moveHyKanbanCard(columns, 'a', 'done', 0)!;
    expect(next[1]?.cards[0]?.id).toBe('a');
    expect(columns[0]?.cards).toHaveLength(2);
    expect(moveHyKanbanCard(next, 'b', 'done', 1)).toBeNull();
    expect(moveHyKanbanCard(columns, 'a', 'done', 3)).toBeNull();
  });
  it('does not commit an approval against a replaced board or cancelled request', async () => {
    const f = TestBed.createComponent(HyKanban);
    f.componentRef.setInput('columns', columns);
    let complete: (value: boolean) => void = () => undefined;
    f.componentRef.setInput(
      'canMove',
      () => new Promise<boolean>((resolve) => (complete = resolve)),
    );
    await f.whenStable();
    const pending = f.componentInstance.moveCard('a', 'done', 0);
    expect(f.componentInstance.pending()).toBe(true);
    f.componentInstance.cancelMove();
    complete(true);
    expect(await pending).toBe(false);
    expect(f.componentInstance.columns()).toBe(columns);
  });
  it('applies asynchronous vetoes equally to imperative moves', async () => {
    const f = TestBed.createComponent(HyKanban);
    f.componentRef.setInput('columns', columns);
    f.componentRef.setInput('canMove', () => Promise.resolve(false));
    await f.whenStable();
    expect(await f.componentInstance.moveCard('a', 'done')).toBe(false);
    expect(f.componentInstance.columns()).toBe(columns);
  });
});

describe('Kanban localization', () => {
  const board = [
    { id: 'todo', label: 'Todo', cards: [{ id: 'a', label: 'A' }] },
    { id: 'done', label: 'Done', cards: [] },
  ];
  const labelsOf = (root: HTMLElement) =>
    [...root.querySelectorAll('[aria-label]')].map((element) => element.getAttribute('aria-label'));

  it('uses an app pack for board names and move announcements', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHyalo({
          locale: 'de-AT',
          messages: [
            localeMessages('de', HY_KANBAN_MESSAGES, {
              label: 'Aufgaben',
              moved: (card, column, position, digits) =>
                `${card} nach ${column}, Platz ${digits.format(position)}`,
            }),
          ],
        }),
      ],
    });
    const f = TestBed.createComponent(HyKanban);
    f.componentRef.setInput('columns', board);
    await f.whenStable();
    const root = f.nativeElement as HTMLElement;
    expect(labelsOf(root)).toContain('Aufgaben');
    expect(await f.componentInstance.moveCard('a', 'done', 0, undefined, 'keyboard')).toBe(true);
    await f.whenStable();
    expect(root.textContent).toContain('A nach Done, Platz 1');
  });

  it('keeps the English text by default', async () => {
    const f = TestBed.createComponent(HyKanban);
    f.componentRef.setInput('columns', board);
    f.componentRef.setInput('error', 'Failed');
    await f.whenStable();
    const root = f.nativeElement as HTMLElement;
    expect(labelsOf(root)).toEqual(
      expect.arrayContaining(['Kanban board', 'Drag A', 'Move A earlier', 'Move A later']),
    );
    expect(root.querySelector('[role="alert"] button')?.textContent).toBe('Retry');
    expect(
      [...root.querySelectorAll('[title]')].map((element) => element.getAttribute('title')),
    ).toEqual(['Drag to move', 'Move earlier', 'Move later']);
    expect(
      root.querySelector('hy-button-group')?.getAttribute('aria-label') ??
        root.querySelector('[role="group"]')?.getAttribute('aria-label'),
    ).toBe('Reorder card');
    // A board has many cards, so each one creates its Select only when used.
    expect(root.querySelector('hy-select')).toBeNull();
    expect(root.querySelector('hy-lazy-select .text')?.textContent?.trim()).toBe('Move to column');
    expect(root.querySelector('.message:not(header .message)')?.textContent).toBe('No cards');
    expect(await f.componentInstance.moveCard('a', 'done', 0, undefined, 'keyboard')).toBe(true);
    await f.whenStable();
    expect(root.querySelector('[aria-live]')?.textContent).toBe('A moved to Done, position 1');
  });

  it('uses Persian text for the fa locale and keeps explicit text', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa' })] });
    const f = TestBed.createComponent(HyKanban);
    f.componentRef.setInput('columns', board);
    f.componentRef.setInput('loading', true);
    f.componentRef.setInput('labels', { reorder: 'جابه‌جایی' });
    await f.whenStable();
    const root = f.nativeElement as HTMLElement;
    expect(labelsOf(root)).toEqual(
      expect.arrayContaining(['تختهٔ کانبان', 'کشیدن A', 'انتقال A به بالا', 'جابه‌جایی']),
    );
    expect(root.querySelector('[role="status"]')?.textContent).toBe('در حال بارگیری تخته');
    expect(root.textContent).toContain('کارتی وجود ندارد');
    expect(labelsOf(root)).toEqual(expect.arrayContaining(['انتقال A به پایین']));
    expect(
      [...root.querySelectorAll('[title]')].map((element) => element.getAttribute('title')),
    ).toEqual(['برای جابه‌جایی بکشید', 'انتقال به بالا', 'انتقال به پایین']);
    expect(root.querySelector('hy-lazy-select .text')?.textContent?.trim()).toBe('انتقال به ستون');
    f.componentRef.setInput('loading', false);
    f.componentRef.setInput('label', 'کارهای تیم');
    await f.componentInstance.moveCard('a', 'done', 0);
    await f.whenStable();
    expect(root.querySelector('section')?.getAttribute('aria-label')).toBe('کارهای تیم');
    expect(root.querySelector('[aria-live]')?.textContent).toBe('A به Done رفت، جایگاه ۱');
  });

  it.each(['', 'not a locale!'])(
    'falls back to English and keeps filtering for the locale %j',
    async (locale) => {
      TestBed.configureTestingModule({ providers: [provideHyalo({ locale })] });
      const f = TestBed.createComponent(HyKanban);
      f.componentRef.setInput('columns', [
        {
          id: 'todo',
          label: 'Todo',
          cards: [
            { id: 'a', label: 'Alpha' },
            { id: 'b', label: 'Beta' },
          ],
        },
      ]);
      f.componentRef.setInput('filter', 'alp');
      f.componentRef.setInput('locale', locale);
      await f.whenStable();
      const root = f.nativeElement as HTMLElement;
      expect([...root.querySelectorAll('.card-title')].map((title) => title.textContent)).toEqual([
        'Alpha',
      ]);
      expect(root.querySelector('section')?.getAttribute('aria-label')).toBe('Kanban board');
    },
  );
});

describe('Kanban move announcement', () => {
  const board = [
    { id: 'todo', label: 'Todo', cards: [{ id: 'a', label: 'A' }] },
    { id: 'done', label: 'Done', cards: [] },
  ];

  it('keeps the move result, board and events in agreement when a custom formatter throws', async () => {
    const failure = new Error('formatter failed');
    const handleError = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHyalo({ locale: 'fa' }),
        { provide: ErrorHandler, useValue: { handleError } },
      ],
    });
    const f = TestBed.createComponent(HyKanban);
    f.componentRef.setInput('columns', board);
    f.componentRef.setInput('labels', {
      moved: () => {
        throw failure;
      },
    });
    await f.whenStable();
    const moved = vi.fn();
    const moveError = vi.fn();
    f.componentInstance.moved.subscribe(moved);
    f.componentInstance.moveError.subscribe(moveError);

    expect(await f.componentInstance.moveCard('a', 'done', 0)).toBe(true);
    await f.whenStable();
    expect(f.componentInstance.columns()[1]?.cards.map((card) => card.id)).toEqual(['a']);
    expect(moved).toHaveBeenCalledTimes(1);
    expect(moveError).not.toHaveBeenCalled();
    await Promise.resolve();
    expect(handleError).toHaveBeenCalledWith(failure);
    expect((f.nativeElement as HTMLElement).querySelector('[aria-live]')?.textContent).toBe(
      'A به Done رفت، جایگاه ۱',
    );
  });

  it('falls back to the app locale pack when a custom formatter throws', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHyalo({
          locale: 'de',
          messages: [
            localeMessages('de', HY_KANBAN_MESSAGES, {
              moved: (card, column, position, digits) =>
                `${card} nach ${column}, Platz ${digits.format(position)}`,
            }),
          ],
        }),
        { provide: ErrorHandler, useValue: { handleError: vi.fn() } },
      ],
    });
    const f = TestBed.createComponent(HyKanban);
    f.componentRef.setInput('columns', board);
    f.componentRef.setInput('labels', {
      moved: () => {
        throw new Error('formatter failed');
      },
    });
    await f.whenStable();
    expect(await f.componentInstance.moveCard('a', 'done', 0)).toBe(true);
    await f.whenStable();
    expect((f.nativeElement as HTMLElement).querySelector('[aria-live]')?.textContent).toBe(
      'A nach Done, Platz 1',
    );
  });

  it('keeps the move result when the ErrorHandler rethrows', async () => {
    const rethrown: unknown[] = [];
    const microtask = vi.spyOn(globalThis, 'queueMicrotask').mockImplementation((task) => {
      try {
        task();
      } catch (error) {
        rethrown.push(error);
      }
    });
    try {
      TestBed.configureTestingModule({
        providers: [
          {
            provide: ErrorHandler,
            useValue: {
              handleError: (error: unknown) => {
                throw error;
              },
            },
          },
        ],
      });
      const f = TestBed.createComponent(HyKanban);
      f.componentRef.setInput('columns', board);
      f.componentRef.setInput('labels', {
        moved: () => {
          throw new Error('formatter failed');
        },
      });
      await f.whenStable();
      const events: string[] = [];
      f.componentInstance.moved.subscribe(() => events.push('moved'));
      f.componentInstance.moveError.subscribe(() => events.push('moveError'));
      expect(await f.componentInstance.moveCard('a', 'done', 0)).toBe(true);
      expect(events).toEqual(['moved']);
      expect(f.componentInstance.columns()[1]?.cards.map((card) => card.id)).toEqual(['a']);
      expect(rethrown).toHaveLength(1);
    } finally {
      microtask.mockRestore();
    }
  });

  it('follows a locale change after it is shown', async () => {
    const f = TestBed.createComponent(HyKanban);
    f.componentRef.setInput('columns', board);
    await f.whenStable();
    TestBed.inject(HyLocale).setLocale('fa');
    await f.whenStable();
    const names = [...(f.nativeElement as HTMLElement).querySelectorAll('[aria-label]')].map(
      (element) => element.getAttribute('aria-label'),
    );
    expect(names).toEqual(expect.arrayContaining(['تختهٔ کانبان', 'کشیدن A']));
  });

  it('announces with a custom formatter that works', async () => {
    const f = TestBed.createComponent(HyKanban);
    f.componentRef.setInput('columns', board);
    f.componentRef.setInput('labels', {
      moved: (card: string, column: string) => `${card} → ${column}`,
    });
    await f.whenStable();
    expect(await f.componentInstance.moveCard('a', 'done', 0)).toBe(true);
    await f.whenStable();
    expect((f.nativeElement as HTMLElement).querySelector('[aria-live]')?.textContent).toBe(
      'A → Done',
    );
  });

  it('keeps the built-in text when the labels object is missing', async () => {
    const f = TestBed.createComponent(HyKanban);
    f.componentRef.setInput('columns', board);
    await f.whenStable();
    f.componentRef.setInput('labels', undefined);
    await f.whenStable();
    expect(
      (f.nativeElement as HTMLElement).querySelector('[cdkDragHandle]')?.getAttribute('aria-label'),
    ).toBe('Drag A');
  });

  it('keeps the built-in text for labels that are undefined', async () => {
    const f = TestBed.createComponent(HyKanban);
    f.componentRef.setInput('columns', board);
    f.componentRef.setInput('error', 'Failed');
    f.componentRef.setInput('labels', { drag: undefined, retry: undefined });
    await f.whenStable();
    const root = f.nativeElement as HTMLElement;
    expect(root.querySelector('[cdkDragHandle]')?.getAttribute('aria-label')).toBe('Drag A');
    expect(root.querySelector('[role="alert"] button')?.textContent).toBe('Retry');
  });

  it('uses the digits of the chosen locale in the move announcement', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa-u-nu-latn' })] });
    const f = TestBed.createComponent(HyKanban);
    f.componentRef.setInput('columns', board);
    await f.whenStable();
    expect(await f.componentInstance.moveCard('a', 'done', 0)).toBe(true);
    await f.whenStable();
    expect((f.nativeElement as HTMLElement).querySelector('[aria-live]')?.textContent).toBe(
      'A به Done رفت، جایگاه 1',
    );
  });
});

import { Dialog } from '@angular/cdk/dialog';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  DOCUMENT,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { HyBottomSheetHost } from '@hyalo/angular/bottom-sheet';
import { HyButton } from '@hyalo/angular/button';
import { HyCommand } from '@hyalo/angular/command';
import { HyContextMenu, HyContextMenuTrigger } from '@hyalo/angular/context-menu';
import { isRtl } from '@hyalo/angular/core';
import { HyField, HyInput } from '@hyalo/angular/field';
import { HySidebar } from '@hyalo/angular/sidebar';
import { HyIcon } from '@hyalo/angular/icon';
import { HySplitter, type HySplitterPane } from '@hyalo/angular/splitter';
import { HyTabs, HyTab } from '@hyalo/angular/tabs';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';
import { DocsWorkspaceManifest } from './workspace-manifest';
import { EXAMPLE } from './examples/workspace';

const RECORDS = [
  {
    id: 'access',
    title: 'Access review',
    owner: 'Maya Chen',
    summary: 'Review workspace permissions before inviting the support team.',
  },
  {
    id: 'retention',
    title: 'Retention policy',
    owner: 'Eli Brooks',
    summary: 'Review which activity records the workspace needs to retain.',
  },
  {
    id: 'handover',
    title: 'Support handover',
    owner: 'Sam Noor',
    summary: 'Confirm that the on-call team can find the latest operating instructions.',
  },
] as const;
type RecordId = (typeof RECORDS)[number]['id'];
type Shortcut = '7' | '8' | '9';
const ACTIVITY_SHORTCUT: Shortcut = '8';

@Component({
  selector: 'docs-workspace-page',
  imports: [
    NgTemplateOutlet,
    HyBottomSheetHost,
    HyButton,
    HyContextMenu,
    HyContextMenuTrigger,
    HyField,
    HyInput,
    HySidebar,
    HyIcon,
    HySplitter,
    HyTabs,
    HyTab,
    DocsPage,
    DocsExample,
    DocsWorkspaceManifest,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './workspace.html',
  styleUrl: './workspace.css',
})
export default class Page {
  protected readonly example = EXAMPLE;
  protected readonly records = RECORDS;
  protected readonly selected = signal<RecordId>('access');
  protected readonly record = computed(
    () => RECORDS.find(({ id }) => id === this.selected()) ?? RECORDS[0],
  );
  protected readonly tab = signal<string | undefined>('summary');
  protected readonly sizes = signal<readonly number[]>([34, 66]);
  protected readonly collapsed = signal(false);
  protected readonly solid = signal(false);
  protected readonly compact = signal(false);
  protected readonly narrow = signal(false);
  protected readonly sheetOpen = signal(false);
  private readonly sheetDirection = signal<'ltr' | 'rtl'>('ltr');
  protected readonly message = signal('');
  protected readonly shortcutMessage = signal('');
  protected readonly flagShortcut = signal<Shortcut | null>('7');
  protected readonly flags = signal<ReadonlySet<RecordId>>(new Set());
  protected readonly notes = signal<Partial<Record<RecordId, string>>>({});
  protected readonly panes: readonly HySplitterPane[] = [
    { id: 'list', label: 'Review queue', min: 27, max: 53 },
    { id: 'detail', label: 'Review details', min: 47 },
  ];
  private readonly root = viewChild.required<ElementRef<HTMLElement>>('workspace');
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly dialogs = inject(Dialog);
  private readonly palette = inject(HyCommand);

  private readonly commands = [
    {
      id: 'flag',
      label: 'Toggle review flag',
      shortcut: (): Shortcut | null => this.flagShortcut(),
      run: (): void => {
        const id = this.selected();
        const flags = new Set(this.flags());
        const flagged = !flags.delete(id);
        if (flagged) flags.add(id);
        this.flags.set(flags);
        this.message.set(flagged ? 'Review flagged' : 'Review flag removed');
      },
    },
    {
      id: 'activity',
      label: 'Show activity',
      shortcut: (): Shortcut => ACTIVITY_SHORTCUT,
      run: (): void => {
        this.tab.set('activity');
        if (this.narrow()) this.openSheet();
        this.message.set('Activity selected');
      },
    },
  ];

  protected readonly menuItems = computed(() =>
    this.commands.map(({ id, label, shortcut }) => ({
      id,
      label,
      shortcut: shortcut() ? 'Ctrl/Cmd + Shift + ' + shortcut() : undefined,
    })),
  );
  protected readonly flagKeys = computed(() => this.shortcutLabel(this.flagShortcut()));
  protected readonly sheetOptions = computed(() => ({
    breakpoints: [0.65, 1],
    scrollHandoff: true,
    direction: this.sheetDirection(),
    material: this.solid() ? ('solid' as const) : undefined,
  }));

  constructor() {
    afterNextRender(() => {
      const root = this.root().nativeElement;
      const window = this.document.defaultView;
      if (!window) return;
      const measure = (): void => this.setNarrow(root.clientWidth < 650);
      measure();
      if (typeof ResizeObserver === 'function') {
        const observer = new ResizeObserver(measure);
        observer.observe(root);
        this.destroy.onDestroy(() => observer.disconnect());
      } else {
        window.addEventListener('resize', measure);
        this.destroy.onDestroy(() => window.removeEventListener('resize', measure));
      }
    });
  }

  protected pick(id: RecordId): void {
    this.selected.set(id);
    if (this.narrow()) this.openSheet();
  }

  protected updateNote(note: string): void {
    this.notes.update((notes) => ({ ...notes, [this.selected()]: note }));
  }

  protected configureShortcut(value: string): void {
    if (value === ACTIVITY_SHORTCUT) {
      this.shortcutMessage.set('That shortcut already opens Activity. Choose another.');
      return;
    }
    if (value !== '' && value !== '7' && value !== '9') return;
    this.flagShortcut.set(value || null);
    this.shortcutMessage.set('');
  }

  protected run(id: string): void {
    this.commands.find((command) => command.id === id)?.run();
  }

  protected openPalette(): void {
    const ref = this.palette.open({
      label: 'Workspace commands',
      items: this.menuItems().map((item) => ({ ...item, value: item.id })),
    });
    const unregister = this.destroy.onDestroy(() => ref.close());
    ref.closed.pipe(takeUntilDestroyed(this.destroy)).subscribe((item) => {
      unregister();
      if (item) this.run(item.value);
    });
  }

  protected onShortcut(event: KeyboardEvent): void {
    if (
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      event.keyCode === 229 ||
      event.altKey ||
      !event.shiftKey ||
      event.ctrlKey === event.metaKey ||
      this.dialogs.openDialogs.length ||
      event
        .composedPath()
        .some((target) =>
          (target as Element).matches?.(
            'input, textarea, select, [contenteditable], [role="textbox"], [role="combobox"]',
          ),
        )
    )
      return;
    const command = this.commands.find(({ shortcut }) => {
      const digit = shortcut();
      return digit && event.code === 'Digit' + digit;
    });
    if (!command) return;
    event.preventDefault();
    command.run();
  }

  private openSheet(): void {
    this.sheetDirection.set(isRtl(this.root().nativeElement) ? 'rtl' : 'ltr');
    this.sheetOpen.set(true);
  }

  private shortcutLabel(digit: Shortcut | null): string | undefined {
    return digit ? 'Control+Shift+' + digit + ' Meta+Shift+' + digit : undefined;
  }

  private setNarrow(narrow: boolean): void {
    if (this.narrow() === narrow) return;
    const root = this.root().nativeElement;
    const focused = this.document.activeElement;
    const restore = this.sheetOpen() || !!focused?.closest('hy-splitter, .workspace-narrow');
    this.sheetOpen.set(false);
    this.narrow.set(narrow);
    if (restore) {
      afterNextRender(
        () => {
          root
            .querySelector<HTMLElement>('[data-review][aria-current="true"]')
            ?.focus({ preventScroll: true });
        },
        { injector: this.injector },
      );
    }
  }
}

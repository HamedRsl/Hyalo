import { HyIcon } from '@hyalo/angular/icon';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  InjectionToken,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { FormValueControl } from '@angular/forms/signals';
import { HyValueControl } from '@hyalo/angular/field';
import {
  definedLabels,
  HyLocale,
  resolveLocale,
  ɵinjectLocaleMessages,
  type HyLocaleMessages,
} from '@hyalo/angular/core';
import type { Editor, EditorOptions, Extensions, JSONContent } from '@tiptap/core';
import type { StarterKitOptions } from '@tiptap/starter-kit';
export type HyRichTextCommand =
  | 'bold'
  | 'italic'
  | 'underline'
  | 'strike'
  | 'code'
  | 'bulletList'
  | 'orderedList'
  | 'blockquote'
  | 'horizontalRule'
  | 'undo'
  | 'redo'
  | 'clear'
  | 'paragraph'
  | 'heading1'
  | 'heading2'
  | 'heading3';
export interface HyRichTextAction {
  readonly command: HyRichTextCommand;
  readonly label: string;
}
export const HY_RICH_TEXT_ACTIONS: readonly HyRichTextAction[] = [
  { command: 'bold', label: 'Bold' },
  { command: 'italic', label: 'Italic' },
  { command: 'underline', label: 'Underline' },
  { command: 'strike', label: 'Strike through' },
  { command: 'heading2', label: 'Heading' },
  { command: 'bulletList', label: 'Bullet list' },
  { command: 'orderedList', label: 'Numbered list' },
  { command: 'blockquote', label: 'Quote' },
  { command: 'undo', label: 'Undo' },
  { command: 'redo', label: 'Redo' },
];
/** Built-in text of the rich text editor. Pass any subset to `labels` to replace it. */
export interface HyRichTextLabels {
  /** Accessible name of the editor when it has no label. */
  readonly name: string;
  /** Accessible name of the toolbar. */
  readonly toolbar: string;
  readonly link: string;
  readonly image: string;
  readonly linkUrl: string;
  readonly imageUrl: string;
  readonly apply: string;
  readonly cancel: string;
  readonly invalidUrl: string;
  readonly loading: string;
  readonly loadFailed: string;
  readonly retry: string;
  readonly characters: (count: number, limit: number | null) => string;
}
interface RichTextMessages extends HyRichTextLabels {
  readonly placeholder: string;
}
type RichTextPack = Omit<RichTextMessages, 'characters'> & {
  readonly characters: (count: number, limit: number | null, digits: Intl.NumberFormat) => string;
};

/** Text and character-count formatter used by the editor. */
export const HY_RICH_TEXT_MESSAGES: HyLocaleMessages<RichTextPack> = {
  en: {
    placeholder: 'Write something',
    name: 'Rich text',
    toolbar: 'Text formatting',
    link: 'Link',
    image: 'Image',
    linkUrl: 'Link URL',
    imageUrl: 'Image URL',
    apply: 'Apply',
    cancel: 'Cancel',
    invalidUrl: 'Enter an absolute HTTP or HTTPS URL. Links also accept mailto and tel.',
    loading: 'Loading editor',
    loadFailed: 'Editor could not load.',
    retry: 'Retry',
    characters: (count, limit) => `${count} characters${limit !== null ? ' / ' + limit : ''}`,
    },
  fa: {
    placeholder: 'چیزی بنویسید',
    name: 'ویرایشگر متن',
    toolbar: 'قالب‌بندی متن',
    link: 'پیوند',
    image: 'تصویر',
    linkUrl: 'نشانی پیوند',
    imageUrl: 'نشانی تصویر',
    apply: 'اعمال',
    cancel: 'لغو',
    invalidUrl:
      'یک نشانی کامل با HTTP یا HTTPS وارد کنید. پیوند نشانی mailto و tel را هم می‌پذیرد.',
    loading: 'در حال بارگیری ویرایشگر',
    loadFailed: 'ویرایشگر بارگیری نشد.',
    retry: 'تلاش دوباره',
    characters: (count, limit, digits) =>
      `${digits.format(count)} نویسه${limit !== null ? ' / ' + digits.format(limit) : ''}`,
  },
};

/** Names of the default toolbar buttons. */
export const HY_RICH_TEXT_COMMAND_MESSAGES: HyLocaleMessages<
  Partial<Record<HyRichTextCommand, string>>
> = {
  en: {
    bold: 'Bold',
    italic: 'Italic',
    underline: 'Underline',
    strike: 'Strike through',
    bulletList: 'Bullet list',
    orderedList: 'Numbered list',
    blockquote: 'Quote',
    undo: 'Undo',
    redo: 'Redo',
    heading2: 'Heading',
  },
  fa: {
      bold: 'پررنگ',
      italic: 'کج',
      underline: 'زیرخط',
      strike: 'خط‌خورده',
      bulletList: 'فهرست نقطه‌ای',
      orderedList: 'فهرست شماره‌دار',
      blockquote: 'نقل قول',
      undo: 'برگرداندن',
      redo: 'انجام دوباره',
      heading2: 'عنوان',
    },
};
export function getHyRichTextText(value: JSONContent | null): string {
  const visit = (node: JSONContent, depth: number): string =>
    depth > 100
      ? ''
      : (node.text ?? '') +
        (node.content
          ?.map((child) => visit(child, depth + 1))
          .join(node.type === 'doc' ? '\n' : '') ?? '');
  return value ? visit(value, 0) : '';
}
export function isHyRichTextUrl(value: string, image = false): boolean {
  try {
    const url = new URL(value);
    return (image ? ['https:', 'http:'] : ['https:', 'http:', 'mailto:', 'tel:']).includes(
      url.protocol,
    );
  } catch {
    return false;
  }
}
let engine: Promise<typeof import('./engine')> | undefined;
const loadEngine = (): Promise<typeof import('./engine')> =>
  (engine ??= import('./engine').catch((error: unknown) => {
    engine = undefined;
    throw error;
  }));
export const HY_RICH_TEXT_LOADER = new InjectionToken<() => Promise<typeof import('./engine')>>(
  'HY_RICH_TEXT_LOADER',
  { providedIn: 'root', factory: () => loadEngine },
);
@Component({
  imports: [HyIcon],
  selector: 'hy-rich-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(focusout)': 'leave($event)' },
  templateUrl: './rich-text.html',
  styleUrls: ['../internal/compact-base.css', './rich-text.css'],
})
export class HyRichText extends HyValueControl implements FormValueControl<JSONContent | null> {
  override readonly labelable = false;
  protected readonly commandIcons: Record<HyRichTextCommand, string> = {
    bold: 'bold',
    italic: 'italic',
    underline: 'underline',
    strike: 'strike',
    code: 'code',
    heading1: 'heading',
    heading2: 'heading',
    heading3: 'heading',
    paragraph: 'paragraph',
    bulletList: 'list-bullets',
    orderedList: 'list-numbers',
    blockquote: 'quote',
    horizontalRule: 'minus',
    clear: 'text-clear',
    undo: 'undo',
    redo: 'redo',
  };
  readonly value = model<JSONContent | null>(null);
  /** Defaults to the localized "Write something". */
  readonly placeholder = input<string>();
  readonly minHeight = input('12rem');
  readonly maxHeight = input('32rem');
  /** Defaults to `HY_RICH_TEXT_ACTIONS` with localized button names. */
  readonly toolbar = input<readonly HyRichTextAction[]>();
  readonly showToolbar = input(true);
  readonly showCount = input(true);
  readonly characterLimit = input<number | null>(null);
  readonly images = input(false);
  readonly links = input(true);
  readonly starterKit = input<Partial<StarterKitOptions>>({});
  readonly extensions = input<Extensions | (() => Promise<Extensions>)>([]);
  readonly editorOptions = input<Partial<EditorOptions>>({});
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  /** Replaces any of the built-in text. */
  readonly labels = input<Partial<HyRichTextLabels>>({});
  readonly initialized = output<Editor>();
  readonly updated = output<{
    readonly json: JSONContent | null;
    readonly html: string;
    readonly text: string;
  }>();
  readonly selectionChanged = output<{ readonly from: number; readonly to: number }>();
  readonly focused = output<void>();
  readonly blurred = output<void>();
  readonly failed = output<unknown>();
  private readonly load = inject(HY_RICH_TEXT_LOADER);
  private readonly globalLocale = inject(HyLocale);
  /** Blank or invalid locales fall back to English. */
  private readonly effectiveLocale = computed(() =>
    resolveLocale(this.locale() || this.globalLocale.locale()),
  );
  /** Persian counts use the digits of the chosen locale, so `fa-u-nu-latn` keeps Latin digits. */
  private readonly pack = ɵinjectLocaleMessages(HY_RICH_TEXT_MESSAGES, this.effectiveLocale);
  private readonly commandMessages = ɵinjectLocaleMessages(
    HY_RICH_TEXT_COMMAND_MESSAGES,
    this.effectiveLocale,
  );
  private readonly messages = computed<RichTextMessages>(() => {
    const pack = this.pack();
    const digits = new Intl.NumberFormat(this.effectiveLocale());
    return { ...pack, characters: (count, limit) => pack.characters(count, limit, digits) };
  });
  /** A plain string, so a new `labels` object with the same name does not reconfigure the running editor. */
  private readonly accessibleName = computed(() => this.label() || this.text().name);
  /** Persian text is isolated in the counter, so its digits keep their order inside a left-to-right page. */
  protected readonly isolateCount = computed(
    () => new Intl.Locale(this.effectiveLocale()).language === 'fa',
  );
  protected readonly text = computed(() => ({
    ...this.messages(),
    ...definedLabels(this.labels()),
  }));
  private readonly effectivePlaceholder = computed(
    () => this.placeholder() ?? this.messages().placeholder,
  );
  private readonly destroy = inject(DestroyRef);
  private readonly mount = viewChild.required<ElementRef<HTMLElement>>('mount');
  private editor: Editor | undefined;
  /** The placeholder the running editor shows. */
  private shownPlaceholder = '';
  /** The `placeholder` input the running editor was created with. */
  private createdPlaceholderInput: string | undefined;
  private revision = 0;
  private lastValue: JSONContent | null = null;
  protected readonly ready = signal(false);
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly revisionSignal = signal(0);
  protected readonly characters = signal(0);
  protected readonly urlEditor = signal<'link' | 'image' | null>(null);
  protected readonly url = signal('');
  protected readonly urlError = signal(false);
  protected readonly fallback = computed(
    () => getHyRichTextText(this.value()) || this.effectivePlaceholder(),
  );
  private readonly defaultToolbar = computed(() =>
    HY_RICH_TEXT_ACTIONS.map((action) => ({
      ...action,
      label: this.commandMessages()[action.command] ?? action.label,
    })),
  );
  protected readonly actions = computed(() =>
    (this.toolbar() ?? this.defaultToolbar()).map((action) => ({
      ...action,
      active: this.active(action.command),
      available: this.available(action.command),
    })),
  );
  private readonly settings = computed(() => ({
    starterKit: this.starterKit(),
    extensions: this.extensions(),
    limit: this.characterLimit(),
    images: this.images(),
    options: this.editorOptions(),
  }));
  constructor() {
    super();
    afterNextRender(() => this.ready.set(true));
    afterRenderEffect(() => {
      const ready = this.ready(),
        settings = this.settings();
      if (ready)
        untracked(() => {
          void this.initialize(settings);
        });
    });
    afterRenderEffect(() => {
      this.status();
      const blocked = this.blocked(),
        label = this.accessibleName(),
        name = this.name(),
        invalid = this.showsError(),
        describedBy = this.describedBy(),
        required = this.required();
      untracked(() => {
        if (!this.editor) return;
        this.editor.setEditable(!blocked, false);
        this.editor.setOptions({
          editorProps: {
            ...this.editorOptions().editorProps,
            attributes: {
              ...(this.editorOptions().editorProps?.attributes instanceof Function
                ? {}
                : this.editorOptions().editorProps?.attributes),
              class: 'hy-rich-text-content',
              id: this.id(),
              role: 'textbox',
              'aria-multiline': 'true',
              ...(this.field ? { 'aria-labelledby': this.field.labelId } : { 'aria-label': label }),
              'aria-readonly': String(this.readonly()),
              'aria-disabled': String(this.disabled()),
              'aria-required': String(required),
              'aria-invalid': String(invalid),
              ...(describedBy ? { 'aria-describedby': describedBy } : {}),
              ...(name ? { 'data-name': name } : {}),
            },
          },
        });
      });
    });
    afterRenderEffect(() => {
      this.status();
      const value = this.value();
      untracked(() => {
        if (!this.editor || value === this.lastValue) return;
        // A form can echo an equivalent clone; keep selection and undo history in that case.
        if (JSON.stringify(value) === JSON.stringify(this.lastValue)) {
          this.lastValue = value;
          return;
        }
        try {
          this.editor.commands.setContent(
            value ?? { type: 'doc', content: [{ type: 'paragraph' }] },
            { emitUpdate: false, errorOnInvalidContent: true },
          );
          this.lastValue = value;
          this.refreshState();
        } catch (error) {
          this.failed.emit(error);
        }
      });
    });
    // The placeholder follows the locale without rebuilding the editor, so the selection and undo history survive.
    afterRenderEffect(() => {
      const placeholder = this.effectivePlaceholder();
      untracked(() => this.updatePlaceholder(placeholder));
    });
    this.destroy.onDestroy(() => {
      this.revision++;
      this.editor?.destroy();
      this.editor = undefined;
    });
  }
  /** Changes the placeholder of the running editor without rebuilding it, so the selection and undo history survive. The redraw adds no undo step. An editor from a custom loader without this storage is rebuilt instead, as before. */
  private updatePlaceholder(text: string): void {
    if (!this.editor || text === this.shownPlaceholder) return;
    const storage = (this.editor.storage as { hyPlaceholderText?: { text: string } } | undefined)
      ?.hyPlaceholderText;
    if (!storage) {
      // A custom engine cannot change it in place. As before, only a new placeholder input rebuilds it; a locale change does not.
      if (untracked(this.placeholder) !== this.createdPlaceholderInput)
        void this.initialize(this.settings());
      return;
    }
    storage.text = this.shownPlaceholder = text;
    this.editor.view.dispatch(
      this.editor.state.tr.setMeta('addToHistory', false).setMeta('hyPlaceholder', text),
    );
  }
  private async initialize(settings: ReturnType<HyRichText['settings']>): Promise<void> {
    const revision = ++this.revision;
    this.editor?.destroy();
    this.editor = undefined;
    this.mount().nativeElement.replaceChildren();
    this.status.set('loading');
    try {
      const [engine, extensions] = await Promise.all([
        this.load(),
        typeof settings.extensions === 'function' ? settings.extensions() : settings.extensions,
      ]);
      if (this.destroy.destroyed || revision !== this.revision) return;
      this.createdPlaceholderInput = untracked(this.placeholder);
      const options = settings.options,
        editor = engine.createEditor(this.mount().nativeElement, {
          starterKit: settings.starterKit,
          extensions,
          placeholder: (this.shownPlaceholder = untracked(this.effectivePlaceholder)),
          limit: settings.limit,
          images: settings.images,
          editor: {
            ...options,
            editable: !this.blocked(),
            content: this.value() ?? { type: 'doc', content: [{ type: 'paragraph' }] },
            editorProps: {
              ...options.editorProps,
              attributes: {
                ...(typeof options.editorProps?.attributes === 'object'
                  ? options.editorProps.attributes
                  : {}),
                class: 'hy-rich-text-content',
                id: this.id(),
                role: 'textbox',
                'aria-multiline': 'true',
                ...(this.field
                  ? { 'aria-labelledby': this.field.labelId }
                  : { 'aria-label': this.accessibleName() }),
                'aria-readonly': String(this.readonly()),
                'aria-disabled': String(this.disabled()),
                'aria-required': String(this.required()),
                'aria-invalid': String(this.showsError()),
                ...(this.describedBy() ? { 'aria-describedby': this.describedBy() ?? '' } : {}),
              },
            },
            onUpdate: (props) => {
              if (!this.blocked()) {
                const json = props.editor.isEmpty ? null : props.editor.getJSON();
                this.lastValue = json;
                this.value.set(json);
                this.updated.emit({
                  json,
                  html: props.editor.getHTML(),
                  text: props.editor.getText(),
                });
              }
              this.refreshState();
              options.onUpdate?.(props);
            },
            onSelectionUpdate: (props) => {
              this.selectionChanged.emit({
                from: props.editor.state.selection.from,
                to: props.editor.state.selection.to,
              });
              this.refreshState();
              options.onSelectionUpdate?.(props);
            },
            onFocus: (props) => {
              this.focused.emit();
              options.onFocus?.(props);
            },
            onBlur: (props) => {
              this.blurred.emit();
              options.onBlur?.(props);
            },
            onTransaction: (props) => {
              this.refreshState();
              options.onTransaction?.(props);
            },
          },
        });
      this.editor = editor;
      this.lastValue = this.value();
      this.status.set('ready');
      this.refreshState();
      this.initialized.emit(editor);
    } catch (error) {
      if (!this.destroy.destroyed && revision === this.revision) {
        this.status.set('error');
        this.failed.emit(error);
      }
    }
  }
  private refreshState(): void {
    this.characters.set(this.editor?.getText().length ?? 0);
    this.revisionSignal.update((value) => value + 1);
  }
  private active(command: HyRichTextCommand): boolean {
    this.revisionSignal();
    if (command.startsWith('heading'))
      return this.editor?.isActive('heading', { level: Number(command.slice(-1)) }) ?? false;
    return this.editor?.isActive(command) ?? false;
  }
  private available(command: HyRichTextCommand): boolean {
    this.revisionSignal();
    if (!this.editor || this.blocked()) return false;
    const names: Record<HyRichTextCommand, string> = {
      bold: 'toggleBold',
      italic: 'toggleItalic',
      underline: 'toggleUnderline',
      strike: 'toggleStrike',
      code: 'toggleCode',
      bulletList: 'toggleBulletList',
      orderedList: 'toggleOrderedList',
      blockquote: 'toggleBlockquote',
      horizontalRule: 'setHorizontalRule',
      undo: 'undo',
      redo: 'redo',
      clear: 'clearNodes',
      paragraph: 'setParagraph',
      heading1: 'toggleHeading',
      heading2: 'toggleHeading',
      heading3: 'toggleHeading',
    };
    if (
      typeof (this.editor.commands as unknown as Record<string, unknown>)[names[command]] !==
      'function'
    )
      return false;
    if (command === 'undo') return this.editor.can().undo();
    if (command === 'redo') return this.editor.can().redo();
    return true;
  }
  run(command: HyRichTextCommand): boolean {
    if (!this.editor || !this.available(command)) return false;
    const chain = this.editor.chain().focus();
    switch (command) {
      case 'bold':
        return chain.toggleBold().run();
      case 'italic':
        return chain.toggleItalic().run();
      case 'underline':
        return chain.toggleUnderline().run();
      case 'strike':
        return chain.toggleStrike().run();
      case 'code':
        return chain.toggleCode().run();
      case 'bulletList':
        return chain.toggleBulletList().run();
      case 'orderedList':
        return chain.toggleOrderedList().run();
      case 'blockquote':
        return chain.toggleBlockquote().run();
      case 'horizontalRule':
        return chain.setHorizontalRule().run();
      case 'undo':
        return chain.undo().run();
      case 'redo':
        return chain.redo().run();
      case 'clear':
        return chain.clearNodes().unsetAllMarks().run();
      case 'paragraph':
        return chain.setParagraph().run();
      case 'heading1':
        return chain.toggleHeading({ level: 1 }).run();
      case 'heading2':
        return chain.toggleHeading({ level: 2 }).run();
      case 'heading3':
        return chain.toggleHeading({ level: 3 }).run();
    }
  }
  setLink(href: string): boolean {
    if (
      !this.editor ||
      this.blocked() ||
      !this.links() ||
      typeof this.editor.commands.setLink !== 'function' ||
      (href && !isHyRichTextUrl(href))
    )
      return false;
    return href
      ? this.editor.chain().focus().extendMarkRange('link').setLink({ href }).run()
      : this.editor.chain().focus().extendMarkRange('link').unsetLink().run();
  }
  insertImage(src: string, alt = ''): boolean {
    if (!this.editor || this.blocked() || !this.images() || !isHyRichTextUrl(src, true))
      return false;
    return this.editor.chain().focus().setImage({ src, alt }).run();
  }
  getEditor(): Editor | undefined {
    return this.editor;
  }
  getHTML(): string {
    return this.editor?.getHTML() ?? '';
  }
  getText(): string {
    return this.editor?.getText() ?? getHyRichTextText(this.value());
  }
  setHTML(html: string): boolean {
    if (!this.editor || this.blocked()) return false;
    return this.editor.commands.setContent(html, { emitUpdate: true, errorOnInvalidContent: true });
  }
  override focus(): void {
    this.editor?.commands.focus();
  }
  reset(): void {
    this.urlEditor.set(null);
    this.urlError.set(false);
    if (this.editor) {
      this.editor.commands.setContent(
        this.value() ?? { type: 'doc', content: [{ type: 'paragraph' }] },
        { emitUpdate: false },
      );
      this.lastValue = this.value();
      this.refreshState();
    }
  }
  retry(): void {
    if (this.ready() && this.status() === 'error') void this.initialize(this.settings());
  }
  protected editUrl(kind: 'link' | 'image'): void {
    this.urlEditor.set(kind);
    this.url.set(kind === 'link' ? String(this.editor?.getAttributes('link')['href'] ?? '') : '');
    this.urlError.set(false);
  }
  protected applyUrl(): void {
    const applied =
      this.urlEditor() === 'link' ? this.setLink(this.url()) : this.insertImage(this.url());
    if (applied) this.urlEditor.set(null);
    else this.urlError.set(true);
  }
  protected updateUrl(event: Event): void {
    this.url.set((event.target as HTMLInputElement).value);
  }
}

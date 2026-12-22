import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  TemplateRef,
  afterNextRender,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  viewChildren,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import type { FormValueControl } from '@angular/forms/signals';
import { HyValueControl } from '@hyalo/angular/field';
import { ɵinjectLocaleMessages } from '@hyalo/angular/core';

export interface HyUploadContext {
  readonly signal: AbortSignal;
  readonly progress: (loaded: number, total?: number) => void;
}
export type HyUploader = (file: File, context: HyUploadContext) => Promise<unknown>;
export interface HyUploadState {
  readonly file: File;
  readonly status: 'idle' | 'uploading' | 'success' | 'error' | 'cancelled';
  readonly progress: number | null;
  readonly response?: unknown;
  readonly error?: unknown;
  readonly previewUrl?: string;
}
export interface HyUploadLabels {
  readonly directoryError?: string;
  readonly choose?: string;
  readonly remove?: string;
  readonly preview?: string;
  readonly download?: string;
  readonly upload?: string;
  readonly uploadAll?: string;
  readonly retry?: string;
  readonly cancel?: string;
  readonly status?: Partial<Readonly<Record<HyUploadState['status'], string>>>;
  readonly progress?: (file: File) => string;
  readonly help?: (maxSize: number) => string;
  readonly invalidType?: (file: File) => string;
  readonly tooLarge?: (file: File) => string;
  readonly tooMany?: (file: File) => string;
}
export interface HyUploadFileContext {
  readonly $implicit: File;
  readonly state: HyUploadState;
}
export interface HyUploadToolbarContext {
  readonly $implicit: readonly File[];
  readonly upload: (file?: File) => Promise<void>;
}
const RESULT_LAYER = {
  idle: 'upload',
  uploading: 'progress',
  success: 'done',
  error: 'retry',
  cancelled: 'retry',
} as const satisfies Record<HyUploadState['status'], string>;
export const HY_FILE_UPLOAD_MESSAGES = {
  en: {
    directoryError: 'Could not read this folder.',
    choose: 'Choose files or drop them here',
    remove: 'Remove',
    preview: 'Preview',
    download: 'Download',
    upload: 'Upload',
    uploadAll: 'Upload files',
    retry: 'Retry upload',
    cancel: 'Cancel upload',
    idle: 'Ready',
    uploading: 'Uploading',
    success: 'Completed',
    error: 'Upload failed',
    cancelled: 'Cancelled',
    progress: (file: File) => 'Upload progress for ' + file.name,
    help: (maxSize: number) =>
      'Maximum ' +
      maxSize / 1024 / 1024 +
      ' MB per file. Files stay on this device until your application uploads them.',
    bytes: (size: number) => size + ' bytes',
    invalidType: (file: File) => file.name + ': file type is not accepted.',
    tooLarge: (file: File) => file.name + ': file is too large.',
    tooMany: (file: File) => file.name + ': file limit reached.',
  },
  fa: {
    directoryError: 'خواندن این پوشه ممکن نیست.',
    choose: 'فایل\u200cها را انتخاب کنید یا اینجا رها کنید',
    remove: 'حذف',
    preview: 'پیش\u200cنمایش',
    download: 'دانلود',
    upload: 'بارگذاری',
    uploadAll: 'بارگذاری فایل\u200cها',
    retry: 'تلاش مجدد',
    cancel: 'لغو بارگذاری',
    idle: 'آماده',
    uploading: 'در حال بارگذاری',
    success: 'تکمیل شد',
    error: 'بارگذاری ناموفق بود',
    cancelled: 'لغو شد',
    progress: (file: File) => 'پیشرفت بارگذاری ' + file.name,
    help: (maxSize: number) =>
      'حداکثر ' +
      new Intl.NumberFormat('fa').format(maxSize / 1024 / 1024) +
      ' مگابایت برای هر فایل. فایل‌ها تا زمان بارگذاری توسط برنامه روی این دستگاه باقی می‌مانند.',
    bytes: (size: number) => new Intl.NumberFormat('fa').format(size) + ' بایت',
    invalidType: (file: File) => file.name + ': نوع فایل مجاز نیست.',
    tooLarge: (file: File) => file.name + ': حجم فایل بیش از حد مجاز است.',
    tooMany: (file: File) => file.name + ': به سقف تعداد فایل‌ها رسیده‌اید.',
  },
};

@Component({
  selector: 'hy-file-upload',
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(focusout)': 'leave($event)' },
  templateUrl: './file-upload.html',
  styleUrls: ['../internal/form-control-base.css', './file-upload.css'],
})
export class HyFileUpload extends HyValueControl implements FormValueControl<readonly File[]> {
  readonly value = model<readonly File[]>([]);
  readonly accept = input('');
  readonly multiple = input(false);
  readonly maxSize = input(10 * 1024 * 1024);
  readonly maxFiles = input(5);
  readonly rejected = output<readonly string[]>();
  readonly directory = input(false, { transform: booleanAttribute });
  readonly uploader = input<HyUploader>();
  readonly beforeAdd =
    input<(file: File, signal: AbortSignal) => boolean | File | Promise<boolean | File>>();
  readonly beforeRemove = input<(file: File) => boolean | Promise<boolean>>();
  readonly previewFile = input<(file: File) => string | Promise<string>>();
  readonly downloadFile = input<(file: File) => void | Promise<void>>();
  readonly labels = input<HyUploadLabels>({});
  protected readonly text = ɵinjectLocaleMessages(HY_FILE_UPLOAD_MESSAGES);
  readonly fileTemplate = input<TemplateRef<HyUploadFileContext>>();
  readonly toolbarTemplate = input<TemplateRef<HyUploadToolbarContext>>();
  readonly emptyTemplate = input<TemplateRef<unknown>>();
  readonly uploadStarted = output<File>();
  readonly uploadProgress = output<HyUploadState>();
  readonly uploadCompleted = output<HyUploadState>();
  readonly uploadFailed = output<HyUploadState>();
  readonly uploadCancelled = output<File>();
  readonly actionFailed = output<{ file: File; error: unknown }>();
  readonly previewRequested = output<File>();
  readonly states = signal<readonly HyUploadState[]>([]);
  readonly preparing = signal(false);
  protected readonly resultLayer = RESULT_LAYER;
  // The file whose result controls hold focus, so a state change can move focus with them.
  protected focusedResult: File | undefined;
  protected readonly runUpload = (file?: File): Promise<void> => this.upload(file);
  protected readonly readyFiles = computed(() =>
    this.value().filter((file) => {
      const status = this.state(file).status;
      return status !== 'uploading' && status !== 'success';
    }),
  );
  private readonly injector = inject(Injector);
  private readonly rows = viewChildren<ElementRef<HTMLElement>>('row');
  private readonly requests = new Map<File, AbortController>();
  private preparation: AbortController | undefined;
  private traversal?: AbortController;
  private generation = 0;
  private destroyed = false;
  constructor() {
    super();
    effect(() => {
      const files = this.value();
      for (const file of this.requests.keys()) if (!files.includes(file)) this.cancel(file);
      this.states.update((states) => states.filter((state) => files.includes(state.file)));
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.reset();
    });
  }
  protected readonly dragging = signal(false);
  protected readonly messages = signal<readonly string[]>([]);
  protected statusLabel(status: HyUploadState['status']): string {
    return this.labels().status?.[status] ?? this.text()[status];
  }
  protected uploadReady(): void {
    for (const file of this.readyFiles()) void this.upload(file);
  }
  protected browse(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.addFiles(Array.from(input.files ?? []));
    input.value = '';
  }
  protected drag(event: DragEvent, entered: boolean): void {
    event.preventDefault();
    if (this.blocked()) return;
    this.dragging.set(entered);
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  }
  protected drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const transfer = event.dataTransfer;
    if (!transfer || this.blocked()) return;
    this.traversal?.abort();
    const entries = this.directory()
      ? Array.from(transfer.items ?? [])
          .map((item) => item.webkitGetAsEntry?.())
          .filter((entry) => entry != null)
      : [];
    if (!entries.some((entry) => entry.isDirectory)) {
      this.addFiles(Array.from(transfer.files));
      return;
    }
    const controller = (this.traversal = new AbortController());
    const files: File[] = [];
    void this.readEntries(entries, files, controller.signal)
      .then(
        () => {
          if (!controller.signal.aborted && !this.destroyed) this.addFiles(files);
        },
        () => {
          if (!controller.signal.aborted && !this.destroyed) {
            const errors = [this.labels().directoryError ?? this.text().directoryError];
            this.messages.set(errors);
            this.rejected.emit(errors);
          }
        },
      )
      .finally(() => {
        if (this.traversal === controller) this.traversal = undefined;
      });
  }
  private async readEntries(
    entries: readonly FileSystemEntry[],
    files: File[],
    signal: AbortSignal,
  ): Promise<void> {
    const pending = [...entries].reverse();
    while (pending.length) {
      signal.throwIfAborted();
      const entry = pending.pop();
      if (!entry) continue;
      if (entry.isFile) {
        const file = await new Promise<File>((resolve, reject) =>
          (entry as FileSystemFileEntry).file(resolve, reject),
        );
        Object.defineProperty(file, 'webkitRelativePath', {
          value: entry.fullPath.replace(/^\//, ''),
        });
        files.push(file);
      } else if (entry.isDirectory) {
        const reader = (entry as FileSystemDirectoryEntry).createReader();
        const children: FileSystemEntry[] = [];
        for (;;) {
          signal.throwIfAborted();
          const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
            reader.readEntries(resolve, reject),
          );
          if (!batch.length) break;
          children.push(...batch);
        }
        for (const child of children.reverse()) pending.push(child);
      }
    }
  }
  protected async remove(index: number): Promise<void> {
    const file = this.value()[index];
    const row = this.rows()[index]?.nativeElement;
    if (!file) return;
    // beforeRemove can wait and the list can change meanwhile, so use the file's place in
    // the list at the moment it was removed, not the index from the click.
    const at = await this.confirmRemove(file);
    if (at === null || at < 0) return;
    // The row is still in the DOM here. Only if it still holds focus does focus move on: to
    // the name of the file that takes its place, else the previous file, else the file
    // picker. The name is the row's own wrapper, also around a fileTemplate, and it is
    // labelled with the file name. It is not a button, so a repeated Enter cannot remove
    // another file.
    if (!row?.contains(this.activeElement())) return;
    afterNextRender(
      () => {
        if (!this.focusStillIn(row)) return;
        const rows = this.rows();
        const next = (rows[at] ?? rows[at - 1])?.nativeElement;
        (
          next?.querySelector<HTMLElement>(':scope > .hy-upload-name') ??
          this.element.querySelector<HTMLElement>(':scope > .dropzone > input')
        )?.focus();
      },
      { injector: this.injector },
    );
  }
  async removeFile(file: File): Promise<boolean> {
    return (await this.confirmRemove(file)) !== null;
  }
  // Removes the file once beforeRemove allows it. Returns the file's index in the list at
  // that moment (-1 if it was already gone), or null when nothing was removed.
  private async confirmRemove(file: File): Promise<number | null> {
    if (this.blocked()) return null;
    try {
      if ((await this.beforeRemove()?.(file)) === false || this.destroyed || this.blocked())
        return null;
      this.cancel(file);
      const at = this.value().indexOf(file);
      this.value.update((files) => files.filter((item) => item !== file));
      return at;
    } catch (error) {
      this.actionFailed.emit({ file, error });
      return null;
    }
  }
  state(file: File): HyUploadState {
    return (
      this.states().find((state) => state.file === file) ?? { file, status: 'idle', progress: null }
    );
  }
  private update(file: File, patch: Partial<HyUploadState>): HyUploadState {
    if (patch.status && patch.status !== this.state(file).status) this.keepResultFocus(file);
    const state = { ...this.state(file), ...patch, file };
    this.states.update((states) => [...states.filter((item) => item.file !== file), state]);
    return state;
  }
  async upload(file?: File): Promise<void> {
    const uploader = this.uploader();
    if (!uploader || this.blocked() || this.destroyed) return;
    const files = file ? [file] : [...this.value()];
    await Promise.all(
      files.map(async (item) => {
        if (!this.value().includes(item) || this.requests.has(item)) return;
        const controller = new AbortController();
        this.requests.set(item, controller);
        this.update(item, {
          status: 'uploading',
          progress: 0,
          response: undefined,
          error: undefined,
        });
        const current = (): boolean =>
          !this.destroyed &&
          !controller.signal.aborted &&
          this.requests.get(item) === controller &&
          this.value().includes(item);
        this.uploadStarted.emit(item);
        if (!current()) return;
        try {
          const response = await uploader(item, {
            signal: controller.signal,
            progress: (loaded, total) => {
              if (!current()) return;
              const progress =
                total && total > 0 && Number.isFinite(total) && Number.isFinite(loaded)
                  ? Math.max(0, Math.min(100, (loaded / total) * 100))
                  : null;
              this.uploadProgress.emit(this.update(item, { progress }));
            },
          });
          if (current())
            this.uploadCompleted.emit(
              this.update(item, { status: 'success', progress: 100, response }),
            );
        } catch (error) {
          if (current()) this.uploadFailed.emit(this.update(item, { status: 'error', error }));
        } finally {
          if (this.requests.get(item) === controller) this.requests.delete(item);
        }
      }),
    );
  }
  // The shown result control changes in place, so focus follows it. Focus lands on the
  // progress bar rather than Cancel, and on the status text after a success, so a repeated
  // Enter cannot cancel the upload or remove the file.
  private keepResultFocus(file: File): void {
    // Check the cheap state first: on the server no control was ever focused, and its DOM
    // has no getRootNode.
    if (this.destroyed || this.focusedResult !== file) return;
    if (!this.activeElement()?.closest('.hy-upload-result')) return;
    afterNextRender(
      () => {
        const row = this.rows()[this.value().indexOf(file)]?.nativeElement;
        if (
          !this.focusStillIn(row?.querySelector(':scope > .hy-upload-actions > .hy-upload-result'))
        )
          return;
        (
          row?.querySelector<HTMLElement>(
            ':scope > .hy-upload-actions > .hy-upload-result > .shown :is(progress, button)',
          ) ?? row?.querySelector<HTMLElement>(':scope > .hy-upload-name > .hy-upload-status')
        )?.focus();
      },
      { injector: this.injector },
    );
  }
  // The focused element in this component's own tree, so focus inside a shadow root counts.
  private activeElement(): Element | null {
    return (this.element.getRootNode() as Document | ShadowRoot).activeElement;
  }
  // A deferred focus move runs only if focus is still where this component left it: inside
  // `area`, or dropped to the body because the focused control was hidden or removed. A host
  // can move focus before the move runs, for example from an output handler or an effect on
  // value, and that move is left alone.
  private focusStillIn(area: Element | null | undefined): boolean {
    const active = this.activeElement();
    const { activeElement, body } = this.element.ownerDocument;
    return (!!active && !!area?.contains(active)) || activeElement === body;
  }
  cancel(file: File): void {
    const request = this.requests.get(file);
    if (!request) return;
    this.requests.delete(file);
    request.abort();
    this.update(file, { status: 'cancelled' });
    if (!this.destroyed) this.uploadCancelled.emit(file);
  }
  async preview(file: File): Promise<void> {
    this.previewRequested.emit(file);
    try {
      const url = await this.previewFile()?.(file);
      if (url && !this.destroyed && this.value().includes(file))
        this.update(file, { previewUrl: url });
    } catch (error) {
      if (!this.destroyed) this.actionFailed.emit({ file, error });
    }
  }
  async download(file: File): Promise<void> {
    try {
      await this.downloadFile()?.(file);
    } catch (error) {
      if (!this.destroyed) this.actionFailed.emit({ file, error });
    }
  }
  reset(): void {
    this.generation++;
    this.traversal?.abort();
    this.preparation?.abort();
    this.preparing.set(false);
    for (const file of this.requests.keys()) this.cancel(file);
    this.messages.set([]);
    this.dragging.set(false);
  }
  /** Queue files from a host-owned picker using the same validation as browse and drop. */
  addFiles(incoming: readonly File[]): void {
    if (!incoming.length || this.destroyed || this.blocked()) return;
    const beforeAdd = this.beforeAdd();
    if (!beforeAdd) {
      this.acceptFiles(incoming);
      return;
    }
    this.preparation?.abort();
    const controller = (this.preparation = new AbortController());
    const generation = ++this.generation;
    this.preparing.set(true);
    void Promise.all(
      incoming.map(async (file) => {
        try {
          const result = await beforeAdd(file, controller.signal);
          return result === false ? null : result instanceof File ? result : file;
        } catch (error) {
          if (!controller.signal.aborted && !this.destroyed)
            this.actionFailed.emit({ file, error });
          return null;
        }
      }),
    ).then((files) => {
      if (controller.signal.aborted || this.destroyed || generation !== this.generation) return;
      this.preparing.set(false);
      if (!this.blocked()) this.acceptFiles(files.filter((file): file is File => file !== null));
    });
  }
  private acceptFiles(incoming: readonly File[]): void {
    const next = this.multiple() ? [...this.value()] : [];
    const errors: string[] = [];
    const patterns = this.accept()
      .split(',')
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean);
    for (const file of incoming) {
      const accepted =
        !patterns.length ||
        patterns.some((pattern) =>
          pattern.startsWith('.')
            ? file.name.toLowerCase().endsWith(pattern)
            : pattern.endsWith('/*')
              ? file.type.toLowerCase().startsWith(pattern.slice(0, -1))
              : file.type.toLowerCase() === pattern,
        );
      if (!accepted)
        errors.push(this.labels().invalidType?.(file) ?? this.text().invalidType(file));
      else if (file.size > this.maxSize())
        errors.push(this.labels().tooLarge?.(file) ?? this.text().tooLarge(file));
      else if (next.length >= (this.multiple() ? this.maxFiles() : 1))
        errors.push(this.labels().tooMany?.(file) ?? this.text().tooMany(file));
      else if (
        !next.some(
          (item) =>
            item.name === file.name &&
            item.webkitRelativePath === file.webkitRelativePath &&
            item.size === file.size &&
            item.lastModified === file.lastModified,
        )
      )
        next.push(file);
    }
    if (this.multiple() || next.length) this.value.set(next);
    this.messages.set(errors);
    if (errors.length) this.rejected.emit(errors);
  }
}

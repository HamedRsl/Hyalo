import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  InjectionToken,
  Injector,
  PendingTasks,
  afterNextRender,
  afterRenderEffect,
  booleanAttribute,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ɵHY_SELECT_MESSAGES, ɵinjectLocaleMessages } from '@hyalo/angular/core';
import { HySelect, type HySelectOption } from '@hyalo/angular/select';

/** Fetches the code of Select. Tests replace it to delay or fail the download. */
export const ɵHY_SELECT_LOADER = new InjectionToken<() => Promise<unknown>>('HY_SELECT_LOADER', {
  providedIn: 'root',
  factory: () => () => import('@hyalo/angular/select'),
});

/**
 * A compact Select that keeps `@hyalo/angular/select` out of the initial bundle.
 *
 * A stand-in of the same size is shown first. By default it is a working native
 * picker, and Select replaces it once its code has arrived. With `onDemand` it is a
 * button, and Select is created and opened when the user activates it. If the code
 * cannot be loaded, the native picker is used instead.
 *
 * HySelect must only be used in the `@defer` block of the template. Any other runtime
 * use would put it back in the initial bundle. The code is fetched here rather than by
 * `@defer`, because a started `@defer` cannot be held back while the picker is in use.
 */
@Component({
  selector: 'hy-lazy-select',
  imports: [HySelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lazy-select.html',
  styleUrl: './lazy-select.css',
})
export class ɵHyLazySelect<T> {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly fetchSelect = inject(ɵHY_SELECT_LOADER);
  private readonly messages = ɵinjectLocaleMessages(ɵHY_SELECT_MESSAGES);
  private readonly select = viewChild<HySelect<T>>('select');
  private readonly native = viewChild<ElementRef<HTMLSelectElement>>('nativeSelect');

  readonly options = input.required<readonly HySelectOption<T>[]>();
  readonly value = input<T | null>(null);
  readonly label = input.required<string>();
  /** Defaults to the localized "Select". */
  readonly placeholder = input<string>();
  readonly popupWidth = input<string>();
  readonly disabled = input(false, { transform: booleanAttribute });
  /** For action menus: create Select on first use, and return to the placeholder after each choice. */
  readonly onDemand = input(false, { transform: booleanAttribute });
  readonly valueChange = output<T>();

  private loading = false;
  private readonly loaded = signal(false);
  protected readonly failed = signal(false);
  protected readonly activated = signal(false);
  private activation?: AbortController;
  /** Replacing a focused native picker would close it and drop focus, so the swap waits. */
  protected readonly nativeFocused = signal(false);
  private usedPointer = false;

  protected readonly showSelect = computed(
    () => this.loaded() && (this.onDemand() ? this.activated() : !this.nativeFocused()),
  );
  protected readonly selectedIndex = computed(() =>
    this.options().findIndex((option) => option.value === this.value()),
  );
  protected readonly placeholderText = computed(
    () => this.placeholder() ?? this.messages().placeholder,
  );
  protected readonly text = computed(
    () => this.options()[this.selectedIndex()]?.label ?? this.placeholderText(),
  );

  constructor() {
    // While hydrating, the server's picker is already here and may have been used.
    const served = this.host.querySelector('select');
    const servedValue = served?.value;
    const servedDefault = served?.querySelector<HTMLOptionElement>('option[selected]')?.value;
    afterNextRender(() => {
      if (this.onDemand()) return;
      if (served && servedValue !== servedDefault) this.chooseIndex(servedValue);
      if (this.host.contains(this.activeElement())) this.nativeFocused.set(true);
      void this.load();
    });
    this.destroyRef.onDestroy(() => this.activation?.abort());
  }

  protected async load(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    const finished = this.pendingTasks.add();
    try {
      await this.fetchSelect();
      this.loaded.set(true);
    } catch {
      this.failed.set(true);
    } finally {
      finished();
    }
  }

  protected activate(event?: Event): void {
    // Arrow keys open a select, and must not scroll the page meanwhile.
    event?.preventDefault();
    if (this.activated()) return;
    this.activated.set(true);
    void this.load();

    const activation = new AbortController();
    this.activation = activation;
    const opening = afterRenderEffect(
      {
        read: () => {
          const select = this.select();
          const native = this.native()?.nativeElement;
          if (select ? select.ɵnative() : !native) return;
          activation.abort();
          // The button had focus until it was replaced. Focus elsewhere means the user moved on.
          const active = this.activeElement();
          if (active && active !== active.ownerDocument.body) return;
          (native ?? this.host.querySelector<HTMLElement>('.hy-select__trigger'))?.focus();
          select?.open();
        },
      },
      { injector: this.injector },
    );
    activation.signal.addEventListener('abort', () => opening.destroy());

    // Using anything else while the code loads withdraws the request.
    const cancel = (other: Event): void => {
      if (other.composedPath().includes(this.host)) return;
      activation.abort();
      this.activated.set(false);
    };
    // Focus moves inside one shadow root never reach the document.
    for (const target of new Set([this.host.getRootNode(), this.host.ownerDocument]))
      for (const type of ['pointerdown', 'click', 'focusin'])
        target.addEventListener(type, cancel, { capture: true, signal: activation.signal });
  }

  protected choose(value: T | null): void {
    if (value === null) return;
    if (this.onDemand()) this.select()?.clear();
    this.valueChange.emit(value);
  }

  protected onNativePointerDown(): void {
    this.usedPointer = true;
  }

  protected onNativeKeydown(event: KeyboardEvent): void {
    this.usedPointer = false;
    if (!this.onDemand() || event.key !== 'Enter') return;
    event.preventDefault();
    this.runNativeAction(event.target as HTMLSelectElement);
  }

  protected onNativeChange(event: Event): void {
    const native = event.target as HTMLSelectElement;
    if (!this.onDemand()) this.chooseIndex(native.value);
    // On some systems arrow keys change a closed picker one option at a time, so an
    // action waits for Enter.
    else if (this.usedPointer) this.runNativeAction(native);
  }

  protected onNativeBlur(event: Event): void {
    this.nativeFocused.set(false);
    if (this.onDemand()) (event.target as HTMLSelectElement).value = '';
  }

  private runNativeAction(native: HTMLSelectElement): void {
    const index = native.value;
    native.value = '';
    this.chooseIndex(index);
  }

  private chooseIndex(index: string | undefined): void {
    if (!index || this.disabled()) return;
    const option = this.options()[Number(index)];
    if (option && !option.disabled && option.value !== this.value()) this.choose(option.value);
  }

  private activeElement(): Element | null {
    const root = this.host.getRootNode() as Document | ShadowRoot;
    return root.activeElement ?? this.host.ownerDocument.activeElement;
  }
}

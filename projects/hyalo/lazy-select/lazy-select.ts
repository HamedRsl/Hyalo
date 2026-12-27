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

  /** The stand-in was rendered by the server and is being hydrated. */
  private readonly hydrating = !!this.host.querySelector('.control');
  private loading = false;
  private readonly loaded = signal(false);
  protected readonly failed = signal(false);
  protected readonly activated = signal(false);
  private activation?: AbortController;
  /** Replacing a focused native picker would close it and drop focus, so the swap waits. */
  protected readonly nativeFocused = signal(false);
  private usedPointer = false;
  /** The option that arrow keys reached in the fallback of an action menu. Enter confirms it. */
  private readonly unconfirmedIndex = signal(-1);

  protected readonly showSelect = computed(
    () => this.loaded() && (this.onDemand() ? this.activated() : !this.nativeFocused()),
  );
  /** A failure alone does not replace the button, which may have focus or be under a press. */
  protected readonly showButton = computed(
    () => this.onDemand() && !(this.failed() && this.activated()),
  );
  protected readonly selectedIndex = computed(() =>
    this.options().findIndex((option) => option.value === this.value()),
  );
  protected readonly placeholderText = computed(
    () => this.placeholder() ?? this.messages().placeholder,
  );
  private readonly shownOption = computed(
    () => this.options()[this.unconfirmedIndex()] ?? this.options()[this.selectedIndex()],
  );
  protected readonly text = computed(() => this.shownOption()?.label ?? this.placeholderText());
  protected readonly showsPlaceholder = computed(() => !this.shownOption());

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
    // Lets `whenStable()` wait for Select. Not while hydrating: Angular replays the clicks made
    // before hydration once the app is stable, so a slow download would hold them all back.
    const finished = this.hydrating ? undefined : this.pendingTasks.add();
    // A component that is gone must not keep the app busy until its download ends.
    const unregister = this.destroyRef.onDestroy(() => finished?.());
    try {
      await this.fetchSelect();
      if (!this.destroyRef.destroyed) this.loaded.set(true);
    } catch {
      if (!this.destroyRef.destroyed) this.failed.set(true);
    } finally {
      unregister();
      finished?.();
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
          if (this.focusMovedAway()) return;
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
      this.withdraw();
    };
    // Focus moves inside one shadow root never reach the document.
    for (const target of new Set([this.host.getRootNode(), this.host.ownerDocument]))
      for (const type of ['pointerdown', 'click', 'focusin'])
        target.addEventListener(type, cancel, { capture: true, signal: activation.signal });
  }

  protected onButtonEscape(event: Event): void {
    if (!this.activated()) return;
    // As with an open list, Escape must not also close the dialog around it.
    event.preventDefault();
    event.stopPropagation();
    this.withdraw();
  }

  private withdraw(): void {
    this.activation?.abort();
    this.activated.set(false);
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
    else if (this.usedPointer) this.runNativeAction(native);
    // On some systems arrow keys change a closed picker one option at a time, so an
    // action waits for Enter.
    else this.unconfirmedIndex.set(native.value ? Number(native.value) : -1);
  }

  protected onNativeBlur(event: Event): void {
    // Switching to another tab or window also blurs the picker, but it stays the active element.
    if (this.activeElement() === event.target) return;
    this.nativeFocused.set(false);
    if (this.onDemand()) this.resetNative(event.target as HTMLSelectElement);
  }

  private runNativeAction(native: HTMLSelectElement): void {
    const index = native.value;
    this.resetNative(native);
    this.chooseIndex(index);
  }

  private resetNative(native: HTMLSelectElement): void {
    native.value = '';
    this.unconfirmedIndex.set(-1);
  }

  private chooseIndex(index: string | undefined): void {
    if (!index || this.disabled()) return;
    const option = this.options()[Number(index)];
    if (option && !option.disabled && option.value !== this.value()) this.choose(option.value);
  }

  /**
   * Whether focus is on something else. The button leaves it on the body when it is replaced, or
   * on a focusable container if the click never focused the button, as in Safari on macOS.
   */
  private focusMovedAway(): boolean {
    const active = this.activeElement();
    let node: Element | undefined = this.host;
    while (active && node) {
      if (active.contains(node)) return false;
      node = (node.getRootNode() as ShadowRoot).host;
    }
    return !!active;
  }

  private activeElement(): Element | null {
    const root = this.host.getRootNode() as Document | ShadowRoot;
    return root.activeElement ?? this.host.ownerDocument.activeElement;
  }
}

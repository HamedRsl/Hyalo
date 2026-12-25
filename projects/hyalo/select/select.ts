import { Directionality } from '@angular/cdk/bidi';
import { ɵoptionKey, ɵoptionRange, ɵnearOptionEnd, ɵoptionOffset } from './option-list';
import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  TemplateRef,
  afterNextRender,
  ElementRef,
  PendingTasks,
  booleanAttribute,
  computed,
  effect,
  inject,
  input,
  model,
  output,
  signal,
  resource,
  untracked,
  viewChild,
} from '@angular/core';
import { Combobox, ComboboxPopup, ComboboxWidget } from '@angular/aria/combobox';
import { Listbox, Option } from '@angular/aria/listbox';
import {
  CDK_CONNECTED_OVERLAY_DEFAULT_CONFIG,
  OVERLAY_DEFAULT_CONFIG,
  CdkConnectedOverlay,
  CdkOverlayOrigin,
  Overlay,
  type ConnectedPosition,
  type ConnectedOverlayPositionChange,
  type FlexibleOverlayPopoverLocation,
  type ScrollStrategy,
} from '@angular/cdk/overlay';
import type { FormValueControl } from '@angular/forms/signals';
import {
  HY_CONFIG,
  HyFidelity,
  HyLocale,
  injectId,
  normalizeSearch,
  ɵinjectLocaleMessages,
} from '@hyalo/angular/core';
import { HyIcon } from '@hyalo/angular/icon';
import {
  ɵHY_CLASSIC_FORM_STATE,
  HY_FIELD,
  ɵHY_FORMS_CONTROL,
  type HyFieldControl,
} from '@hyalo/angular/field';
import {
  hyDropdownPositions,
  ɵsetAnchoredMotion,
  ɵHyPresence as HyPresence,
} from '@hyalo/angular/overlay';

/** One choice in a select. */
export interface HySelectOption<T> {
  readonly key?: string | number;
  readonly group?: { readonly key: string; readonly label: string; readonly disabled?: boolean };
  readonly value: T;
  readonly label: string;
  readonly disabled?: boolean;
}

export interface HySelectOptionContext<T> {
  readonly $implicit: HySelectOption<T>;
}
export interface HySelectPageRequest {
  readonly offset: number;
  readonly limit: number;
  readonly signal: AbortSignal;
}
export interface HySelectPage<T> {
  readonly options: readonly HySelectOption<T>[];
  readonly hasMore: boolean;
}

/** Built-in text of the select. Pass any subset to `labels` to replace it. */
export interface HySelectLabels {
  readonly loading: string;
  readonly retry: string;
}

interface KeyedSelectOption<T> {
  readonly index: number;
  readonly option: HySelectOption<T>;
  readonly key: string;
  readonly nativeKey: string;
  readonly disabled: boolean;
  readonly context: HySelectOptionContext<T>;
}

const STRICT_OPTION_EQUAL = (a: unknown, b: unknown): boolean => a === b;

interface SelectMessages extends HySelectLabels {
  readonly placeholder: string;
  readonly customValueLabel: string;
  readonly emptyLabel: string;
}

export const HY_SELECT_MESSAGES = {
  en: {
    placeholder: 'Select',
    customValueLabel: 'Add option',
    emptyLabel: 'No options available',
    loading: 'Loading',
    retry: 'Retry',
  },
  fa: {
    placeholder: 'انتخاب کنید',
    customValueLabel: 'افزودن گزینه',
    emptyLabel: 'گزینه‌ای وجود ندارد',
    loading: 'در حال بارگیری',
    retry: 'تلاش دوباره',
  },
} satisfies Record<string, SelectMessages>;

/**
 * A single-choice select with a glass dropdown, built on Angular Aria's
 * combobox and listbox patterns.
 *
 * ```html
 * <hy-field label="Strap">
 *   <hy-select [options]="straps" [formField]="form.strap" placeholder="Choose a strap" />
 * </hy-field>
 * ```
 *
 * Focus stays on the trigger while the list is open, and options are
 * announced through `aria-activedescendant`. Arrow keys move, Enter or
 * Space picks, Escape closes, and typing jumps to a matching option.
 *
 * Use `native` for the platform picker, or `nativeOnLowFidelity` for an
 * adaptive platform fallback.
 */
@Component({
  selector: 'hy-select',
  providers: [{ provide: ɵHY_FORMS_CONTROL, useExisting: HySelect }],
  imports: [
    NgTemplateOutlet,
    Combobox,
    ComboboxPopup,
    ComboboxWidget,
    Listbox,
    Option,
    CdkConnectedOverlay,
    CdkOverlayOrigin,
    HyIcon,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'hy-select',
    '[attr.data-native]': 'useNative() || null',
    '[attr.data-compact]': 'compact() || null',
    // Read by HySelectHarness.isEmpty(); the same rule floats the hy-field label.
    '[attr.data-empty]': '!filled() || null',
    '[class.hy-select--standalone]': '!field',
    '(focusout)': 'scheduleMode()',
  },
  templateUrl: './select.html',
  styleUrl: './select.css',
})
export class HySelect<T> implements FormValueControl<T | null>, HyFieldControl {
  private readonly policy = inject(HY_CONFIG).components?.select;
  private readonly fidelity = inject(HyFidelity);
  protected readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);
  private readonly destroy = inject(DestroyRef);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly ready = signal(false);
  private pendingNativeKey: string | undefined;
  protected readonly field = inject(HY_FIELD, { optional: true });
  private readonly classic = inject(ɵHY_CLASSIC_FORM_STATE, { self: true, optional: true });
  private readonly trigger = viewChild<ElementRef<HTMLElement>>('trigger');
  private readonly nativeSelect = viewChild<ElementRef<HTMLSelectElement>>('nativeSelect');
  private readonly overlay = viewChild(CdkConnectedOverlay);
  private readonly connectedDefaults = inject(CDK_CONNECTED_OVERLAY_DEFAULT_CONFIG, {
    optional: true,
  });
  /** Whether a value is chosen; null and undefined mean empty. */
  readonly filled = computed(() => this.value() != null);
  private readonly overlayDefaults = inject(OVERLAY_DEFAULT_CONFIG, { optional: true });
  private readonly presence = new HyPresence();
  private readonly direction = inject(Directionality);
  private lastPlacement?: ConnectedPosition;

  /** The choices. */
  readonly options = input.required<readonly HySelectOption<T>[]>();
  /** Selected value, or null when empty. Works with `[formField]`. */
  readonly value = model<T | null>(null);
  /** Text shown while nothing is selected. Defaults to the localized "Select". */
  readonly placeholder = input<string>();
  /** Accessible name when the select is used without a field label. */
  readonly label = input('');
  /** Keep the chevron beside the value in compact toolbars. */
  readonly compact = input(false, { transform: booleanAttribute });
  readonly name = input('');
  readonly optionTemplate = input<TemplateRef<HySelectOptionContext<T>>>();
  readonly compareWith = input<(a: T, b: T) => boolean>(STRICT_OPTION_EQUAL);
  readonly displayWith = input<(value: T) => string>();
  readonly selectedTemplate =
    input<TemplateRef<{ $implicit: T | null; option: HySelectOption<T> | undefined }>>();
  readonly groupTemplate = input<TemplateRef<{ $implicit: string }>>();
  readonly headerTemplate = input<TemplateRef<unknown>>();
  readonly footerTemplate = input<TemplateRef<unknown>>();
  readonly panelClass = input<string | string[]>('hy-select-overlay');
  /** Optional DOM parent for the custom select's dropdown. */
  readonly panelContainer = input<HTMLElement>();
  protected readonly overlayMount = computed<FlexibleOverlayPopoverLocation | null>(() => {
    const parent = this.panelContainer();
    if (parent) return { type: 'parent', element: parent };
    const configured = this.connectedDefaults?.usePopover;
    return configured === undefined
      ? this.overlayDefaults?.usePopover === false
        ? null
        : 'global'
      : configured;
  });
  readonly popupWidth = input<string | number>();
  readonly overlayPositions = input<ConnectedPosition[]>();
  readonly scrollStrategy = input<ScrollStrategy>(inject(Overlay).scrollStrategies.reposition());
  readonly offsetX = input(0);
  readonly offsetY = input(0);
  readonly typeaheadDelay = input(this.policy?.typeaheadDelay ?? 500);
  readonly wrap = input(this.policy?.wrap ?? true);
  readonly canSelectNullable = input(this.policy?.canSelectNullable ?? true);
  /** Return undefined to reject a draft without changing the current selection. */
  readonly createValue = input<(text: string) => T | undefined>();
  readonly customValueRejected = output<{ readonly text: string; readonly error?: unknown }>();
  /** Defaults to the localized "Add option". */
  readonly customValueLabel = input<string>();
  /** Defaults to the localized "No options available". */
  readonly emptyLabel = input<string>();
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  /** Replaces the loading and retry text. */
  readonly labels = input<Partial<HySelectLabels>>({});
  private readonly globalLocale = inject(HyLocale);
  private readonly effectiveLocale = computed(() => this.locale() || this.globalLocale.locale());
  private readonly messages = ɵinjectLocaleMessages(HY_SELECT_MESSAGES, () =>
    this.effectiveLocale(),
  );
  protected readonly text = computed(() => {
    const messages = this.messages();
    return {
      ...messages,
      ...this.labels(),
      placeholder: this.placeholder() ?? messages.placeholder,
      customValueLabel: this.customValueLabel() ?? messages.customValueLabel,
      emptyLabel: this.emptyLabel() ?? messages.emptyLabel,
    };
  });
  readonly virtualized = input(false);
  readonly itemHeight = input(44);
  readonly viewportHeight = input(264);
  readonly pageSize = input(50);
  readonly loadPage = input<(request: HySelectPageRequest) => Promise<HySelectPage<T>>>();
  readonly opened = model(false);
  readonly openedPanel = output<void>();
  readonly closedPanel = output<void>();
  readonly renderedRangeChange = output<{ start: number; end: number; total: number }>();
  readonly formDisabled = signal(false);
  protected readonly effectiveDisabled = computed(() => this.disabled() || this.formDisabled());
  protected readonly customText = signal('');
  private readonly createdSelection = signal<{ value: T; label: string } | undefined>(undefined);
  private readonly remoteOptions = signal<readonly HySelectOption<T>[]>([]);
  private readonly pageOffset = signal(0);
  private readonly hasMore = signal(false);
  private pageController: AbortController | undefined;
  protected readonly virtualOffset = signal(0);
  private readonly virtualKey = signal<string | null>(null);
  protected readonly virtualIndex = computed(() => {
    const key = this.virtualKey();
    const item = key === null ? undefined : this.optionIndex().byKey.get(key);
    return item && !item.disabled ? item.index : -1;
  });
  private searchPrefix = '';
  private lastType = -Infinity;
  protected readonly virtualActiveId = computed(() =>
    this.virtualIndex() < this.virtualRange().start ||
    this.virtualIndex() >= this.virtualRange().end
      ? undefined
      : this.triggerId + '-option-' + this.virtualIndex(),
  );
  private readonly page = resource({
    params: () => {
      const load = this.loadPage();
      return this.expanded() && load
        ? { load, offset: this.pageOffset(), limit: Math.max(1, this.pageSize()) }
        : undefined;
    },
    loader: async ({ params, abortSignal }) => {
      this.pageController?.abort();
      const controller = new AbortController();
      this.pageController = controller;
      const abort = (): void => controller.abort();
      abortSignal.addEventListener('abort', abort, { once: true });
      try {
        return {
          ...(await params.load({
            offset: params.offset,
            limit: params.limit,
            signal: controller.signal,
          })),
          offset: params.offset,
        };
      } finally {
        abortSignal.removeEventListener('abort', abort);
      }
    },
  });
  protected readonly pageBusy = computed(() => this.page.isLoading());
  protected readonly pageFailed = computed(() => this.page.status() === 'error');
  /** Disables the select. Set automatically by Signal Forms. */
  readonly disabled = input(false, { transform: booleanAttribute });
  /** Marks the field as required. Set automatically by Signal Forms. */
  readonly required = input(false, { transform: booleanAttribute });
  /** Set by Signal Forms. */
  readonly invalid = input(false, { transform: booleanAttribute });
  /** Set by Signal Forms. Only the first message is shown. */
  readonly errors = input<readonly { readonly kind: string; readonly message?: string }[]>([]);
  /** Set by Signal Forms. Errors show only after the field is touched. */
  readonly touched = input(false, { transform: booleanAttribute });
  /** Always render a native `<select>`. */
  readonly native = input(false, { transform: booleanAttribute });
  /** Use the platform picker on low fidelity instead of the themed dropdown. */
  readonly nativeOnLowFidelity = input(false, { transform: booleanAttribute });
  /** Emits when the control loses focus, so forms can mark it touched. */
  readonly touch = output<void>();

  readonly labelable = true;
  protected readonly nativeId = injectId('select');
  protected readonly triggerId = this.nativeId + '-trigger';
  protected readonly listboxId = this.nativeId + '-listbox';
  readonly id = computed(() => (this.useNative() ? this.nativeId : this.triggerId));
  readonly ɵformNullValue = null;
  readonly errorMessage = computed(() => {
    const first = this.errors()[0];
    return first?.message ?? first?.kind ?? this.classic?.()?.errorMessage;
  });
  protected readonly effectiveRequired = computed(
    () => this.required() || !!this.classic?.()?.required,
  );
  private readonly invalidState = computed(() => this.invalid() || !!this.classic?.()?.invalid);
  private readonly hasTouched = computed(() => this.touched() || !!this.classic?.()?.touched);

  protected readonly expanded = this.opened;
  /** Stays true while the panel fades out after `expanded` turns false. */
  protected readonly rendered = signal(false);
  protected readonly positions = hyDropdownPositions();
  protected readonly panelWidth = signal(0);
  protected readonly useNative = signal(true);
  private readonly optionIndex = computed(() => {
    const byKey = new Map<string, KeyedSelectOption<T>>();
    const byNativeKey = new Map<string, KeyedSelectOption<T>>();
    const options = [...this.options(), ...this.remoteOptions()];
    const implicitValues = new Set<unknown>(
      options.filter((option) => option.key === undefined).map((option) => option.value),
    );
    const items = options.map((option, index) => {
      const value = option.value;
      const key = ɵoptionKey(option);
      if (byKey.has(key)) throw new Error('HySelect: duplicate option key ' + key);
      const nativeKey =
        option.key === undefined || implicitValues.has(option.key)
          ? key
          : ɵoptionKey({ value: option.key });
      const item: KeyedSelectOption<T> = {
        nativeKey,
        index,
        option,
        key,
        disabled: !!(
          option.disabled ||
          option.group?.disabled ||
          (value == null && (this.effectiveRequired() || !this.canSelectNullable()))
        ),
        context: { $implicit: option },
      };
      byKey.set(key, item);
      byNativeKey.set(nativeKey, item);
      return item;
    });
    return { items, byKey, byNativeKey };
  });
  protected readonly keyedOptions = computed(() => this.optionIndex().items);
  private readonly strictValueIndex = computed(() => {
    const byValue = new Map<T, KeyedSelectOption<T>>();
    for (const item of this.keyedOptions()) {
      // Map considers NaN equal to itself; the comparison contract uses ===.
      const value = item.option.value;
      if (!Number.isNaN(value) && !byValue.has(value)) byValue.set(value, item);
    }
    return byValue;
  });
  private readonly normalizedOptionLabels = computed(() => {
    const locale = this.effectiveLocale();
    return this.keyedOptions().map((item) =>
      item.disabled ? '' : normalizeSearch(this.optionLabel(item.option), locale),
    );
  });
  protected readonly virtualRange = computed(() =>
    ɵoptionRange(
      this.keyedOptions().length,
      this.virtualized(),
      this.virtualOffset(),
      this.itemHeight(),
      this.viewportHeight(),
    ),
  );
  protected readonly visibleOptions = computed(() =>
    this.keyedOptions().slice(this.virtualRange().start, this.virtualRange().end),
  );
  protected readonly groups = computed(() => {
    const groups = new Map<
      string,
      {
        key: string;
        label: string;
        options: KeyedSelectOption<T>[];
      }
    >();
    for (const option of this.keyedOptions()) {
      const key = option.option.group?.key ?? '';
      const group = groups.get(key) ?? {
        key,
        label: option.option.group?.label ?? '',
        options: [],
      };
      group.options.push(option);
      groups.set(key, group);
    }
    return [...groups.values()];
  });
  private readonly selection = computed<{
    first?: KeyedSelectOption<T>;
    equivalentKeys?: ReadonlySet<string>;
  }>(() => {
    const value = this.value();
    if (value == null) return {};
    const compare = this.compareWith();
    if (compare === STRICT_OPTION_EQUAL) {
      return { first: this.strictValueIndex().get(value) };
    }
    if (!this.useNative()) {
      return {
        first: this.keyedOptions().find(
          (item) => item.option.value != null && compare(item.option.value, value),
        ),
      };
    }
    // Preserve native custom-comparator selection flags and use the same pass
    // for the first matching option. A custom predicate cannot be indexed.
    const equivalentKeys = new Set<string>();
    let first: KeyedSelectOption<T> | undefined;
    for (const item of this.keyedOptions()) {
      if (item.option.value == null || !compare(item.option.value, value)) continue;
      first ??= item;
      equivalentKeys.add(item.key);
    }
    return { first, equivalentKeys };
  });
  protected readonly selectedOption = computed(() => this.selection().first?.option);
  protected readonly listValue = computed(() => {
    const v = this.value();
    return v == null ? [] : [this.selectedOption()?.value ?? v];
  });
  protected readonly selectedLabel = computed(() => {
    const option = this.selectedOption();
    if (option) return this.optionLabel(option);
    const value = this.value();
    if (value == null) return undefined;
    const display = this.displayWith();
    if (display) return display(value);
    const created = this.createdSelection();
    return created && this.compareWith()(created.value, value) ? created.label : undefined;
  });
  protected readonly showsError = computed(() =>
    this.field ? this.field.errorShown() : this.invalidState() && this.hasTouched(),
  );

  constructor() {
    effect(() => {
      const direction = this.direction.valueSignal();
      untracked(() => {
        const ref = this.overlay()?.overlayRef;
        const panel = this.panelElement();
        if (!ref?.hasAttached() || !panel) return;
        ref.setDirection(direction);
        ref.updatePosition();
        if (this.lastPlacement) ɵsetAnchoredMotion(panel, this.lastPlacement, direction);
      });
    });
    afterNextRender(() => {
      const trigger = this.trigger()?.nativeElement;
      if (!trigger) return;
      const onKey = (event: KeyboardEvent): void => this.virtualKeys(event);
      trigger.addEventListener('keydown', onKey, true);
      this.destroy.onDestroy(() => trigger.removeEventListener('keydown', onKey, true));
    });
    effect((onCleanup) => {
      const trigger = this.trigger()?.nativeElement;
      if (!this.opened() || this.useNative() || !trigger) return;
      const anchor = this.field ? trigger : this.host;
      const measure = (): void => this.panelWidth.set(anchor.offsetWidth);
      measure();
      if (typeof ResizeObserver !== 'undefined') {
        const resize = new ResizeObserver(measure);
        resize.observe(anchor);
        onCleanup(() => resize.disconnect());
      }
    });
    this.destroy.onDestroy(() => {
      this.pageController?.abort();
      this.presence.cancelExit();
    });
    effect(() => {
      if (!this.opened()) this.pageController?.abort();
    });
    // During hydration the host already contains the server-rendered control.
    // Read the live value before option bindings can restore the server default.
    // A native picker can commit before Angular's change listener exists; unlike
    // synthetic replay, its live selected state is the browser's source of truth.
    const baseline = this.host.querySelector<HTMLSelectElement>('select.hy-select__native');
    const baselineKey = baseline?.value;
    const defaultKey = baseline?.querySelector<HTMLOptionElement>('option[selected]')?.value;
    afterNextRender(() => {
      // This callback only gates this instance's first completed render, not
      // application-wide hydration. Incremental replay may arrive before inputs.
      const key =
        this.pendingNativeKey ?? (baseline && baselineKey !== defaultKey ? baselineKey : undefined);
      this.pendingNativeKey = undefined;
      if (key !== undefined) this.commitNativeKey(key);
      this.ready.set(true);
    });
    effect(() => {
      if (this.effectiveDisabled()) this.opened.set(false);
    });
    effect(() => {
      if (!this.page.hasValue()) return;
      const page = this.page.value();
      this.remoteOptions.update((current) =>
        page.offset ? [...current, ...page.options] : page.options,
      );
      this.hasMore.set(page.hasMore);
    });
    let wasOpen = false;
    effect(() => {
      const open = this.opened();
      if (open === wasOpen) return;
      wasOpen = open;
      if (open) this.openedPanel.emit();
      else this.closedPanel.emit();
    });
    effect(() => this.renderedRangeChange.emit(this.virtualRange()));
    effect(() => {
      const index = this.virtualIndex();
      untracked(() => {
        if (index < 0) {
          this.virtualKey.set(null);
          return;
        }
        if (
          this.expanded() &&
          (index < this.virtualRange().start || index >= this.virtualRange().end)
        )
          this.scrollVirtual(index);
      });
    });
    effect(() => {
      this.ready();
      this.native();
      this.nativeOnLowFidelity();
      this.fidelity.tier();
      this.scheduleMode();
    });
    effect(() => {
      const open = this.expanded();
      untracked(() => {
        const panel = this.panelElement();
        if (open) {
          // Reopened while fading out: turn the exit around.
          if (panel && this.presence.leaving) this.presence.enter(panel);
          this.rendered.set(true);
        } else if (panel) {
          this.presence.leave(panel, () => this.rendered.set(false));
        } else {
          this.rendered.set(false);
        }
      });
    });
    this.field?.register({
      id: this.id,
      invalid: computed(() => this.invalidState() && this.hasTouched()),
      rawInvalid: this.invalidState,
      touched: this.hasTouched,
      dirty: computed(() => !!this.classic?.()?.dirty),
      pending: computed(() => !!this.classic?.()?.pending),
      errorMessage: this.errorMessage,
      required: this.effectiveRequired,
      disabled: this.effectiveDisabled,
      filled: this.filled,
      labelable: true,
    });
  }

  protected setExpanded(open: boolean): void {
    if (open && this.effectiveDisabled()) return;
    if (open)
      this.panelWidth.set(
        (this.field ? this.trigger()?.nativeElement : this.host)?.offsetWidth ?? 0,
      );
    if (!open) {
      this.searchPrefix = '';
      this.lastType = -Infinity;
    }
    this.expanded.set(open);
  }

  /** Runs when the overlay attaches a fresh panel. */
  protected onAttach(): void {
    const panel = this.panelElement();
    if (panel) {
      const ref = this.overlay()?.overlayRef;
      if (ref && this.lastPlacement)
        ɵsetAnchoredMotion(panel, this.lastPlacement, ref.getDirection());
      this.presence.enter(panel);
    }
  }

  /** CDK reports the actual pair after collision fitting, not the preferred side. */
  protected onPositionChange(event: ConnectedOverlayPositionChange): void {
    const panel = this.panelElement();
    const ref = this.overlay()?.overlayRef;
    this.lastPlacement = event.connectionPair;
    if (panel && ref) ɵsetAnchoredMotion(panel, event.connectionPair, ref.getDirection());
  }

  protected onDetach(): void {
    this.lastPlacement = undefined;
    this.presence.cancelExit();
  }

  private panelElement(): HTMLElement | null {
    return (
      this.overlay()?.overlayRef?.overlayElement.querySelector<HTMLElement>('.hy-select__panel') ??
      null
    );
  }

  protected pick(values: readonly T[]): void {
    if (!values.length) return;
    const next = values[values.length - 1];
    if (next == null) {
      if (this.canSelectNullable()) this.clear();
      return;
    }
    if (this.effectiveDisabled() || this.isSelected(next)) return;
    this.value.set(next);
    this.close();
  }

  /** Closes after a click on an option, including the one already selected. */
  protected onPanelClick(event: MouseEvent): void {
    const option = (event.target as Element | null)?.closest('[role="option"]');
    if (option && option.getAttribute('aria-disabled') !== 'true') this.close();
  }

  /** Clears the current value and restores the placeholder when selection is optional. */
  clear(): void {
    if (this.effectiveRequired() || this.effectiveDisabled()) return;
    this.value.set(null);
    const select = this.nativeSelect()?.nativeElement;
    if (this.useNative() && select) {
      // The DOM selection can change even when the empty model value does not.
      select.value = '';
    }
    this.createdSelection.set(undefined);
    this.close();
  }

  close(): void {
    this.setExpanded(false);
    if (!this.useNative()) this.trigger()?.nativeElement.focus();
  }
  open(): void {
    if (this.useNative()) {
      const select = this.nativeSelect()?.nativeElement;
      if (!select || this.effectiveDisabled()) return;
      select.focus();
      try {
        select.showPicker?.();
      } catch (error: unknown) {
        if (!(error instanceof DOMException)) throw error;
        // A browser can require user activation or decline the platform picker.
      }
      return;
    }
    this.setExpanded(true);
  }
  toggle(): void {
    if (this.useNative()) this.open();
    else this.setExpanded(!this.expanded());
  }
  retry(): void {
    this.page.reload();
  }
  loadMore(): void {
    if (!this.pageBusy() && this.hasMore()) this.pageOffset.set(this.remoteOptions().length);
  }
  protected scrollOptions(event: Event): void {
    const panel = event.target as HTMLElement;
    this.virtualOffset.set(panel.scrollTop);
    const active = this.virtualIndex();
    if (active >= 0 && (active < this.virtualRange().start || active >= this.virtualRange().end))
      this.virtualKey.set(null);
    if (ɵnearOptionEnd(panel, this.itemHeight())) this.loadMore();
  }
  protected optionLabel(option: HySelectOption<T>): string {
    return this.displayWith()?.(option.value) ?? option.label;
  }
  protected isSelected(value: T): boolean {
    const selected = this.value();
    return value != null && selected != null && this.compareWith()(value, selected);
  }
  protected isNativeSelected(item: KeyedSelectOption<T>): boolean {
    const value = this.value();
    if (value == null || item.option.value == null) return false;
    return (
      this.selection().equivalentKeys?.has(item.key) ??
      STRICT_OPTION_EQUAL(item.option.value, value)
    );
  }
  protected commitCustom(event: Event): void {
    if (event instanceof KeyboardEvent) {
      if (event.key === 'Tab' && event.shiftKey) {
        event.preventDefault();
        this.trigger()?.nativeElement.focus();
        return;
      }
      if (event.key === 'Tab' || event.key === 'Escape') return;
      event.stopPropagation();
      if (event.key !== 'Enter' || event.isComposing) return;
    }
    event.preventDefault();
    event.stopPropagation();
    const create = this.createValue();
    const text = this.customText().trim();
    if (this.effectiveDisabled() || !create || !text) return;
    let value: T | undefined;
    try {
      value = create(text);
    } catch (error) {
      this.customValueRejected.emit({ text, error });
      return;
    }
    if (
      value === undefined ||
      (value === null && (this.effectiveRequired() || !this.canSelectNullable()))
    ) {
      this.customValueRejected.emit({ text });
      return;
    }
    this.customText.set('');
    if (value === null) this.clear();
    else {
      this.createdSelection.set({ value, label: text });
      this.value.set(value);
      this.close();
    }
  }
  protected relayOptionKey(event: KeyboardEvent, listbox: HTMLElement): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
    } else if (event.target === event.currentTarget) {
      listbox.dispatchEvent(new KeyboardEvent(event.type, event));
    }
  }

  protected virtualKeys(event: KeyboardEvent): void {
    if (event.key === 'Tab' && !event.shiftKey && this.expanded() && this.createValue()) {
      const draft = this.panelElement()?.querySelector<HTMLInputElement>('.hy-select__draft');
      if (draft) {
        event.preventDefault();
        draft.focus();
      }
      return;
    }
    if (
      !this.virtualized() ||
      this.effectiveDisabled() ||
      event.isComposing ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    if (event.key.length === 1 && event.key !== ' ') {
      this.searchVirtual(event);
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', 'Escape', ' '].includes(event.key))
      return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.key === 'Escape') {
      this.close();
      return;
    }
    const items = this.keyedOptions();
    if (event.key === 'Enter' || event.key === ' ') {
      if (!this.expanded()) {
        this.open();
        return;
      }
      const item = items[this.virtualIndex()];
      if (item && !item.disabled) this.pick([item.option.value]);
      return;
    }
    this.open();
    const direction = event.key === 'ArrowUp' || event.key === 'End' ? -1 : 1;
    let index =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? items.length - 1
          : this.virtualIndex() < 0 && direction < 0
            ? items.length - 1
            : this.virtualIndex() + direction;
    const wraps = this.wrap() && (event.key === 'ArrowDown' || event.key === 'ArrowUp');
    for (let count = 0; count < items.length; count++, index += direction) {
      if (wraps) index = (index + items.length) % items.length;
      if (index < 0 || index >= items.length) return;
      if (!items[index]?.disabled) {
        this.focusVirtual(index);
        return;
      }
    }
  }

  private searchVirtual(event: KeyboardEvent): void {
    event.preventDefault();
    event.stopImmediatePropagation();
    this.open();
    const key = normalizeSearch(event.key, this.effectiveLocale());
    const interval = event.timeStamp - this.lastType;
    const previous = interval <= this.typeaheadDelay() ? this.searchPrefix : '';
    this.searchPrefix = previous + key;
    this.lastType = event.timeStamp;
    const repeat = previous.length > 0 && Array.from(previous).every((letter) => letter === key);
    const query = repeat ? key : this.searchPrefix;
    const items = this.keyedOptions();
    const active = this.virtualIndex();
    const labels = this.normalizedOptionLabels();
    for (let step = previous && !repeat ? 0 : 1; step <= items.length; step++) {
      const index = (active + step + items.length) % items.length;
      const item = items[index];
      if (item && !item.disabled && labels[index]?.startsWith(query)) {
        this.focusVirtual(index);
        return;
      }
    }
  }

  private focusVirtual(index: number): void {
    const option = this.keyedOptions()[index];
    if (!option || option.disabled) return;
    this.virtualKey.set(option.key);
    this.scrollVirtual(index);
  }
  private scrollVirtual(index: number): void {
    this.virtualOffset.set(ɵoptionOffset(index, this.itemHeight(), this.viewportHeight()));
    queueMicrotask(() => {
      const panel = this.panelElement();
      if (panel) panel.scrollTop = this.virtualOffset();
    });
  }

  protected scheduleMode(): void {
    // Tracked so whenStable() also waits for the first switch away from the native picker.
    const finished = this.pendingTasks.add();
    queueMicrotask(() => {
      try {
        if (this.destroy.destroyed || !this.ready()) return;
        if (this.expanded() || this.host.contains(this.document.activeElement)) return;
        this.useNative.set(
          this.native() || (this.nativeOnLowFidelity() && this.fidelity.tier() === 'low'),
        );
      } finally {
        finished();
      }
    });
  }

  protected pickNative(event: Event): void {
    const key = (event.target as HTMLSelectElement).value;
    if (!this.ready()) {
      this.pendingNativeKey = key;
      return;
    }
    this.commitNativeKey(key);
  }

  private commitNativeKey(key: string): void {
    if (this.effectiveDisabled()) return;
    if (!key) {
      if (this.effectiveRequired() || !this.canSelectNullable()) {
        const select = this.nativeSelect()?.nativeElement;
        if (select) select.value = this.selection().first?.nativeKey ?? '';
      } else this.clear();
      return;
    }
    const choice = this.optionIndex().byNativeKey.get(key);
    if (choice && !choice.disabled) {
      if (choice.option.value == null) this.clear();
      else this.value.set(choice.option.value);
    }
  }
}

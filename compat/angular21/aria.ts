/**
 * Angular 21 version of the Angular Aria 22 parts that Hyalo uses.
 *
 * Listbox and Option wrap the public Aria 21 directives. Aria 21 has no combobox for a
 * plain button: its Combobox needs an `<input>` inside. The combobox directives here
 * are adapted from Angular Aria 22.2.1 (angular/components, src/aria/combobox).
 * Only the behavior for a button that opens a listbox is included.
 *
 * Copyright Google LLC. The MIT license text is in THIRD_PARTY_NOTICES.md.
 */
import {
  DestroyRef,
  Directive,
  ElementRef,
  InjectionToken,
  TemplateRef,
  ViewContainerRef,
  afterNextRender,
  afterRenderEffect,
  booleanAttribute,
  computed,
  contentChildren,
  inject,
  input,
  model,
  signal,
  type EmbeddedViewRef,
  type OnDestroy,
  type OnInit,
} from '@angular/core';
import { Listbox as AriaListbox, Option } from '@angular/aria/listbox';
import { injectId } from '@hyalo/angular/core';

export { Option };

const COMBOBOX_POPUP = new InjectionToken<ComboboxPopup>('COMBOBOX_POPUP');

/** Keys sent to the listbox while it is open. The value tells if a held key repeats. */
const RELAYED_KEYS = new Map([
  ['ArrowUp', true],
  ['ArrowDown', true],
  ['ArrowLeft', true],
  ['ArrowRight', true],
  ['Home', false],
  ['End', false],
  ['PageUp', false],
  ['PageDown', false],
  ['Enter', false],
]);
const SHIFT_KEYS = new Set(['ArrowUp', 'ArrowDown', 'Home', 'End']);

@Directive({
  selector: '[ngCombobox]',
  exportAs: 'ngCombobox',
  host: {
    role: 'combobox',
    '[attr.aria-autocomplete]': 'popup() ? "list" : "none"',
    '[attr.aria-disabled]': 'disabled()',
    '[attr.aria-readonly]': 'readonly() ? "true" : null',
    '[attr.aria-expanded]': 'expanded()',
    '[attr.aria-activedescendant]': 'popup()?.activeDescendant()',
    '[attr.aria-controls]': 'popup()?.popupId()',
    '[attr.aria-haspopup]': 'popup()?.popupType()',
    '[attr.tabindex]': 'disabled() && !softDisabled() ? -1 : 0',
    '[attr.disabled]': 'disabled() && !softDisabled() ? "" : null',
    '(keydown)': 'onKeydown($event)',
    '(focusin)': 'focused = true',
    '(focusout)': 'onFocusout()',
    '(click)': 'onClick($event)',
  },
})
export class Combobox {
  readonly disabled = input(false, { transform: booleanAttribute });
  readonly readonly = input(false, { transform: booleanAttribute });
  readonly softDisabled = input(true, { transform: booleanAttribute });
  readonly expanded = model(false);
  /** Set by the popup directive that points to this combobox. */
  readonly popup = signal<ComboboxPopup | undefined>(undefined);
  protected focused = false;

  constructor() {
    if (inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.matches('input, textarea'))
      throw new Error('The Angular 21 combobox adapter supports buttons only.');
  }

  protected onClick(event: MouseEvent): void {
    // A held Enter also makes the browser click the button. Such clicks have no position.
    const fromKey = event.isTrusted && !event.detail && !event.screenX && !event.screenY;
    if (fromKey || this.disabled() || this.readonly() || hasModifier(event)) return;
    this.expanded.update((open) => !open);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.disabled()) return;
    const { key } = event;
    if (!this.expanded()) {
      if (this.readonly() || event.repeat || hasModifier(event)) return;
      if (key !== 'ArrowDown' && key !== 'Enter' && key !== ' ') return;
      this.expanded.set(true);
    } else if (key === 'Escape' && !event.repeat && !hasModifier(event)) {
      this.expanded.set(false);
    } else if (this.relays(event)) {
      this.popup()?.relay(event);
    } else return;
    // A listbox does not use the horizontal arrows, so the browser keeps them.
    if (key !== 'ArrowLeft' && key !== 'ArrowRight') event.preventDefault();
    event.stopPropagation();
  }

  protected onFocusout(): void {
    this.focused = false;
    this.closeWhenFocusLeaves();
  }

  /** Waits for the next focus target, which may be inside the popup. */
  closeWhenFocusLeaves(): void {
    setTimeout(() => {
      if (!this.focused && !this.popup()?.focused) this.expanded.set(false);
    });
  }

  private relays(event: KeyboardEvent): boolean {
    const { key } = event;
    const repeats = RELAYED_KEYS.get(key);
    if (event.repeat && !repeats) return false;
    if (this.readonly() && (key === 'Enter' || repeats === undefined)) return false;
    if (event.altKey) return false;
    if (event.ctrlKey !== event.metaKey && !event.shiftKey) return key.toLowerCase() === 'a';
    if (event.ctrlKey || event.metaKey) return false;
    if (event.shiftKey) return SHIFT_KEYS.has(key);
    return repeats !== undefined || key.length === 1;
  }
}

/** Shows its template while the combobox is open. */
@Directive({
  selector: 'ng-template[ngComboboxPopup]',
  exportAs: 'ngComboboxPopup',
  providers: [{ provide: COMBOBOX_POPUP, useExisting: ComboboxPopup }],
})
export class ComboboxPopup implements OnInit, OnDestroy {
  private readonly template = inject<TemplateRef<unknown>>(TemplateRef);
  private readonly container = inject(ViewContainerRef);
  private readonly widget = signal<ComboboxWidget | undefined>(undefined);
  private view: EmbeddedViewRef<unknown> | undefined;
  private owner: Combobox | undefined;

  readonly combobox = input.required<Combobox>();
  readonly popupType = input<'dialog' | 'grid' | 'listbox' | 'tree'>('listbox');
  readonly popupId = computed(() => this.widget()?.popupId());
  readonly activeDescendant = computed(() => this.widget()?.activeDescendant());
  focused = false;

  constructor() {
    afterRenderEffect({
      write: () => {
        if (this.combobox().expanded())
          this.view ??= this.container.createEmbeddedView(this.template);
        else this.clear();
      },
    });
  }

  ngOnInit(): void {
    this.owner = this.combobox();
    this.owner.popup.set(this);
  }

  ngOnDestroy(): void {
    this.owner?.popup.set(undefined);
    this.clear();
  }

  registerWidget(widget: ComboboxWidget | undefined): void {
    this.widget.set(widget);
  }

  relay(event: KeyboardEvent): void {
    this.widget()?.element.dispatchEvent(new KeyboardEvent(event.type, event));
  }

  focusLeft(): void {
    this.focused = false;
    this.owner?.closeWhenFocusLeaves();
  }

  private clear(): void {
    this.view?.destroy();
    this.view = undefined;
  }
}

/** Receives the keys of the combobox and reports the id of the active option. */
@Directive({
  selector: '[ngComboboxWidget]',
  exportAs: 'ngComboboxWidget',
  host: { '(focusin)': 'popup.focused = true', '(focusout)': 'onFocusout($event)' },
})
export class ComboboxWidget implements OnInit, OnDestroy {
  protected readonly popup = inject(COMBOBOX_POPUP);
  private readonly fallbackId = injectId('combobox-widget');
  readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly activeDescendant = input<string | undefined>();
  readonly popupId = signal<string | undefined>(undefined);

  constructor() {
    afterNextRender(() => {
      this.element.id ||= this.fallbackId;
      this.popupId.set(this.element.id);
    });
  }

  ngOnInit(): void {
    this.popup.registerWidget(this);
  }

  ngOnDestroy(): void {
    this.popup.registerWidget(undefined);
  }

  protected onFocusout(event: FocusEvent): void {
    if (!this.element.contains(event.relatedTarget as Node | null)) this.popup.focusLeft();
  }
}

/** The Aria 21 listbox with the Aria 22 names: `value` and `activeDescendant`. */
@Directive({
  selector: '[ngListbox]',
  // Aria 21 already exports the name ngListbox on this element, so the build renames ours.
  exportAs: 'hyListbox',
  hostDirectives: [
    {
      directive: AriaListbox,
      inputs: [
        'id',
        'orientation',
        'multi',
        'wrap',
        'softDisabled',
        'focusMode',
        'selectionMode',
        'typeaheadDelay',
        'disabled',
        'readonly',
        'values: value',
      ],
      outputs: ['valuesChange: valueChange'],
    },
  ],
  host: { '(click)': 'onClick($event)' },
})
export class Listbox<V> {
  private readonly inPopup = !!inject(COMBOBOX_POPUP, { optional: true });
  private readonly listbox = inject<AriaListbox<V>>(AriaListbox, { self: true });
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly options = contentChildren<Option<V>>(Option, { descendants: true });
  private selecting = false;

  /** The id of the active option. */
  readonly activeDescendant = computed(() =>
    this.options()
      .find((option) => option.active())
      ?.id(),
  );

  constructor() {
    // Aria 21 focuses the listbox on every key. A list without a tabindex ignores that, so
    // focus stays on the combobox, as in Aria 22. Later renders do not write the value again.
    if (this.inPopup) afterNextRender({ write: () => this.element.removeAttribute('tabindex') });
    // Aria 21 selects on pointerdown, so a touch that starts a scroll would pick an option.
    // Aria 22 selects on click. Hold the real event back and replay it from the click. This
    // listener is added before the ones of Aria, and option content still gets the event.
    const hold = (event: Event): void => {
      if (!this.selecting) event.stopImmediatePropagation();
    };
    // Aria 21 returns to the first option when the options change, until the list has had
    // focus. Focus stays on the combobox here, so the first key has to count as focus.
    const interact = (): void => {
      this.element.dispatchEvent(new FocusEvent('focusin'));
    };
    this.element.addEventListener('pointerdown', hold);
    this.element.addEventListener('keydown', interact, { capture: true, once: true });
    // Aria 21 leaves the list without an active option when that option is removed.
    afterRenderEffect({
      write: () => {
        if (this.options().length && !this.activeDescendant()) this.listbox.gotoFirst();
      },
    });
    inject(DestroyRef).onDestroy(() => {
      this.element.removeEventListener('pointerdown', hold);
      this.element.removeEventListener('keydown', interact, { capture: true });
    });
  }

  scrollActiveItemIntoView(options?: ScrollIntoViewOptions): void {
    this.listbox.scrollActiveItemIntoView(options);
  }

  gotoFirst(): void {
    this.listbox.gotoFirst();
  }

  protected onClick(event: MouseEvent): void {
    // Aria 21 ignores events from SVG elements, so the option itself is the target.
    const option = (event.target as Element | null)?.closest('[role="option"]');
    this.selecting = true;
    try {
      option?.dispatchEvent(new PointerEvent('pointerdown', event));
    } finally {
      this.selecting = false;
    }
  }
}

function hasModifier(event: KeyboardEvent | MouseEvent): boolean {
  return event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;
}

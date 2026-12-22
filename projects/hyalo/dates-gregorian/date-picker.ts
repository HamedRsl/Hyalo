import { isDateAvailable } from './date-validation';
import { HyLocale, ɵinjectLocaleMessages, resolveLocale } from '@hyalo/angular/core';
import { HyIcon } from '@hyalo/angular/icon';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  afterRenderEffect,
  effect,
  inject,
  input,
  linkedSignal,
  model,
  output,
  viewChild,
} from '@angular/core';
import { CdkConnectedOverlay, CdkOverlayOrigin } from '@angular/cdk/overlay';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import type { FormValueControl } from '@angular/forms/signals';
import { HyValueControl, ɵHY_FORMS_CONTROL } from '@hyalo/angular/field';
import { hyDropdownPositions } from '@hyalo/angular/overlay';
import { HyCalendar, type HyCalendarOptions } from './calendar';
import { HY_DATE_ADAPTER, type HyDate, type HyDateAdapter } from './date-adapter';
export const HY_DATE_PICKER_MESSAGES = {
  en: {
    calendarLabel: 'Calendar',
    applyLabel: 'Apply',
    cancelLabel: 'Cancel',
    closeLabel: 'Close calendar',
    dialogLabel: 'Choose date',
    validationMessage: 'Enter an available date as YYYY/MM/DD.',
    placeholder: 'YYYY/MM/DD',
  },
  fa: {
    calendarLabel: 'تقویم',
    applyLabel: 'اعمال',
    cancelLabel: 'لغو',
    closeLabel: 'بستن تقویم',
    dialogLabel: 'انتخاب تاریخ',
    validationMessage: 'یک تاریخ مجاز با قالب سال/ماه/روز وارد کنید.',
    placeholder: 'سال/ماه/روز',
  },
};

@Component({
  selector: 'hy-date-picker',
  providers: [{ provide: ɵHY_FORMS_CONTROL, useExisting: HyDatePicker }],
  imports: [HyIcon, HyCalendar, CdkConnectedOverlay, CdkOverlayOrigin, CdkTrapFocus],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(focusout)': 'leave($event)' },
  templateUrl: './date-picker.html',
  styleUrls: ['../internal/form-control-base.css', './date-picker.css'],
})
export class HyDatePicker extends HyValueControl implements FormValueControl<HyDate | null> {
  readonly value = model<HyDate | null>(null);
  /** @internal A classic null write clears the date rather than restoring a template value. */
  readonly ɵformNullValue = null;
  readonly adapter = input<HyDateAdapter<HyDate>>(inject(HY_DATE_ADAPTER));
  private readonly globalLocale = inject(HyLocale);
  readonly locale = input<string>();
  protected readonly effectiveLocale = computed(() =>
    resolveLocale(this.locale() || this.globalLocale.locale()),
  );
  protected readonly messages = ɵinjectLocaleMessages(HY_DATE_PICKER_MESSAGES, () =>
    this.effectiveLocale(),
  );
  readonly calendarLabel = input<string>();
  readonly min = input<HyDate>();
  readonly max = input<HyDate>();
  readonly referenceDate = input<HyDate>('2026-01-01');
  readonly isDateDisabled = input<(date: HyDate) => boolean>(() => false);
  readonly calendarOptions = input<HyCalendarOptions>({});
  protected readonly defaultCellClass = (): string => '';
  readonly touchUi = input(false);
  /** Opt-in calendar transaction; typed input retains its existing immediate behavior. */
  readonly confirmation = input(false);
  readonly applyLabel = input<string>();
  readonly cancelLabel = input<string>();
  protected readonly pendingDate = linkedSignal({
    source: () => ({ value: this.value(), open: this.opened() }),
    computation: ({ value }) => value,
  });
  protected readonly canApply = computed(() => {
    const date = this.pendingDate();
    return (
      !!date &&
      !this.blocked() &&
      isDateAvailable(date, this.adapter(), this.min(), this.max(), this.isDateDisabled())
    );
  });
  apply(): void {
    if (!this.canApply()) return;
    this.value.set(this.pendingDate());
    this.error.set('');
    this.close();
  }
  cancel(): void {
    this.close();
  }
  readonly closeLabel = input<string>();
  readonly dialogLabel = input<string>();
  readonly opened = model(false);
  readonly opening = output<void>();
  readonly openedPanel = output<void>();
  readonly closedPanel = output<void>();
  readonly visibilityChange = output<boolean>();
  protected readonly positions = hyDropdownPositions();
  protected readonly touchPositions = hyDropdownPositions(0);
  protected readonly open = this.opened;
  constructor() {
    super();
    effect(() => {
      if (this.blocked()) this.open.set(false);
    });
    let wasOpen = false;
    effect(() => {
      const open = this.open();
      if (open === wasOpen) return;
      wasOpen = open;
      this.visibilityChange.emit(open);
      if (open) this.opening.emit();
    });
    effect(() => this.validationChange.emit(this.validationError()));
    afterRenderEffect(() =>
      this.element
        .querySelector<HTMLInputElement>('input')
        ?.setCustomValidity(this.validationError() ?? ''),
    );
  }
  protected readonly calendar = viewChild(HyCalendar);
  private readonly panel = viewChild<ElementRef<HTMLElement>>('datePanel');
  private opener: HTMLElement | null = null;
  private restoreInput: boolean | undefined;
  protected readonly error = linkedSignal(() => {
    this.value();
    return '';
  });
  readonly validationMessage = input<string>();
  readonly validationError = computed(() => this.error() || null);
  readonly validationChange = output<string | null>();
  protected readonly draft = linkedSignal(() =>
    this.value() ? this.adapter().inputText(this.value() as HyDate, this.effectiveLocale()) : '',
  );
  protected readonly display = computed(() =>
    this.value() ? this.adapter().format(this.value() as HyDate, this.effectiveLocale()) : '',
  );
  protected edit(event: Event): void {
    if (this.blocked() || ('isComposing' in event && event.isComposing)) return;
    const text = (event.target as HTMLInputElement).value;
    if (!text.trim()) {
      this.value.set(null);
      this.draft.set('');
      this.error.set('');
      return;
    }
    const date = this.adapter().parse(text);
    if (
      date &&
      isDateAvailable(date, this.adapter(), this.min(), this.max(), this.isDateDisabled())
    ) {
      this.value.set(date);
      this.error.set('');
    } else {
      this.value.set(null);
      this.error.set(this.validationMessage() ?? this.messages().validationMessage);
    }
    this.draft.set(text);
    (event.target as HTMLInputElement).setCustomValidity(this.error());
  }
  show(): void {
    if (!this.blocked()) this.open.set(true);
  }
  protected attached(): void {
    const active = this.element.ownerDocument.activeElement;
    this.opener = active instanceof HTMLElement ? active : null;
    this.openedPanel.emit();
    queueMicrotask(() => {
      const panel = this.panel()?.nativeElement;
      if (!this.open() || !panel) return;
      this.calendar()?.focusActive();
      if (!panel.contains(panel.ownerDocument.activeElement)) {
        (panel.querySelector<HTMLElement>('button:not([disabled])') ?? panel).focus();
      }
    });
  }
  protected detached(): void {
    const opener = this.opener;
    const restoreInput = this.restoreInput;
    this.opener = null;
    this.restoreInput = undefined;
    if (restoreInput) this.focus();
    else if (restoreInput === undefined && opener?.isConnected) opener.focus();
    this.closedPanel.emit();
  }
  protected pick(date: HyDate): void {
    if (this.blocked()) return;
    if (this.confirmation()) {
      this.pendingDate.set(date);
      return;
    }
    this.value.set(date);
    this.error.set('');
    this.close();
  }
  close(restore = true): void {
    this.pendingDate.set(this.value());
    if (this.opener) this.restoreInput = restore;
    else if (restore) this.focus();
    this.open.set(false);
    this.touch.emit();
  }
  hide(): void {
    this.close();
  }
  toggle(): void {
    if (this.open()) this.close();
    else this.show();
  }
  protected keys(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
    }
  }
  /** @internal Clear transient display state after a programmatic classic form write. */
  ɵafterClassicWrite(): void {
    this.reset();
  }
  reset(): void {
    this.open.set(false);
    this.error.set('');
    this.draft.set(
      this.value() ? this.adapter().inputText(this.value() as HyDate, this.effectiveLocale()) : '',
    );
  }
}

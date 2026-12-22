import {
  DestroyRef,
  Directive,
  ElementRef,
  Injector,
  PendingTasks,
  effect,
  forwardRef,
  inject,
  input,
  signal,
  untracked,
  type DoCheck,
  type ModelSignal,
  type OutputRef,
  type WritableSignal,
} from '@angular/core';
import {
  NG_VALUE_ACCESSOR,
  NgControl,
  Validators,
  type AbstractControl,
  type ControlValueAccessor,
} from '@angular/forms';
import type { Subscription } from 'rxjs';
import {
  ɵHY_CLASSIC_FORM_STATE,
  ɵHY_FORMS_CONTROL,
  type ɵHyClassicFormState,
} from './field-control';

/** Value and disabled ownership used by the opt-in classic forms adapter. */
export interface HyFormsControl<T> {
  readonly value?: ModelSignal<T>;
  readonly checked?: ModelSignal<T>;
  readonly formDisabled: WritableSignal<boolean>;
  readonly touch?: OutputRef<void>;
  /** @internal Built-in model value for a null classic write. */
  readonly ɵformNullValue?: T;
  /** @internal Reset a built-in draft after a classic write, even if the value is unchanged. */
  ɵafterClassicWrite?(): void;
}

/**
 * Connect a custom control to Reactive Forms or ngModel.
 * `<hy-number-input hyForms [formControl]="control" />`
 * Import this directive with the appropriate Angular forms module. Do not put
 * `[formField]` and this adapter on the same control.
 */
@Directive({
  selector: '[hyForms]',
  exportAs: 'hyForms',
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => HyForms), multi: true },
    { provide: ɵHY_CLASSIC_FORM_STATE, useFactory: () => inject(HyForms).state },
  ],
  host: { '(focusout)': 'leave($event)' },
})
export class HyForms<T> implements ControlValueAccessor, DoCheck {
  readonly hyForms = input<HyFormsControl<T> | ''>();
  private readonly injector = inject(Injector);
  private readonly destroy = inject(DestroyRef);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly formState = signal<ɵHyClassicFormState | null>(null);
  readonly state = this.formState.asReadonly();
  private onChange: (value: T) => void = () => undefined;
  private onTouched: () => void = () => undefined;
  private writing = false;
  private hasValue = false;
  private pending: T | null = null;
  private disabled = false;
  private target?: HyFormsControl<T>;
  private empty!: T;
  private control: AbstractControl | null = null;
  private subscription?: Subscription;
  private controlLookupQueued = false;

  constructor() {
    effect((cleanup) => {
      const explicit = this.hyForms();
      const target =
        explicit ||
        (this.injector.get(ɵHY_FORMS_CONTROL, null, { self: true }) as HyFormsControl<T> | null);
      const model = target?.value ?? target?.checked;
      if (!target || !model) throw new Error('hyForms requires a value or checked model.');
      this.target = target;
      this.empty = 'ɵformNullValue' in target ? (target.ɵformNullValue as T) : untracked(model);
      target.formDisabled.set(this.disabled);
      // Classic writes can reset drafts by reading the model and its formatting inputs.
      // Keep those reads out of the attachment effect so edits can't replay stale writes.
      if (this.hasValue) untracked(() => this.apply(this.pending));
      const change = model.subscribe((value) => {
        if (!this.writing) this.onChange(value);
      });
      const touch = target.touch?.subscribe(() => this.onTouched());
      cleanup(() => {
        change.unsubscribe();
        touch?.unsubscribe();
        target.formDisabled.set(false);
        if (this.target === target) this.target = undefined;
      });
    });
    this.destroy.onDestroy(() => this.subscription?.unsubscribe());
  }

  ngDoCheck(): void {
    // Resolve NgControl here, after Angular has created its value accessor.
    const binding = this.injector.get(NgControl, null, { self: true });
    this.observeControl(binding?.control ?? null);
    if (!binding || this.control || this.controlLookupQueued) return;

    // FormControlName may register with its group later in this render. Wait
    // until the check finishes before publishing that first metadata snapshot.
    this.controlLookupQueued = true;
    const finished = this.pendingTasks.add();
    queueMicrotask(() => {
      try {
        if (!this.destroy.destroyed) this.observeControl(binding.control);
      } finally {
        this.controlLookupQueued = false;
        finished();
      }
    });
  }

  private observeControl(control: AbstractControl | null): void {
    if (control !== this.control) {
      this.subscription?.unsubscribe();
      this.control = control;
      this.subscription = control?.events.subscribe(() => this.readState());
    }
    // Reactive Forms callers can change validity or touch state without emitting.
    this.readState();
  }

  private readState(): void {
    const control = this.control;
    if (!control) {
      this.formState.set(null);
      return;
    }
    const errors = control.errors;
    const first = errors ? Object.keys(errors)[0] : undefined;
    const detail: unknown = first ? errors?.[first] : undefined;
    const errorMessage =
      typeof detail === 'object' &&
      detail !== null &&
      'message' in detail &&
      typeof detail.message === 'string'
        ? detail.message
        : first;
    const required =
      control.hasValidator(Validators.required) || control.hasValidator(Validators.requiredTrue);
    const current = untracked(this.formState);
    if (
      current &&
      current.invalid === control.invalid &&
      current.touched === control.touched &&
      current.dirty === control.dirty &&
      current.pending === control.pending &&
      current.required === required &&
      current.errorMessage === errorMessage
    )
      return;

    this.formState.set({
      invalid: control.invalid,
      touched: control.touched,
      dirty: control.dirty,
      pending: control.pending,
      required,
      errorMessage,
    });
  }

  writeValue(value: T | null): void {
    this.pending = value;
    this.hasValue = true;
    this.apply(value);
  }
  registerOnChange(fn: (value: T) => void): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }
  setDisabledState(disabled: boolean): void {
    this.disabled = disabled;
    this.target?.formDisabled.set(disabled);
  }
  protected leave(event: FocusEvent): void {
    if (!this.host.contains(event.relatedTarget as Node | null)) this.onTouched();
  }
  private apply(value: T | null): void {
    const model = this.target?.value ?? this.target?.checked;
    if (!model) return;
    this.writing = true;
    try {
      model.set(value === null ? this.empty : value);
      this.target?.ɵafterClassicWrite?.();
    } finally {
      this.writing = false;
    }
  }
}

import { InjectionToken, type Signal } from '@angular/core';
import type { HyFormsControl } from './forms-bridge';

/**
 * What a control tells the field around it. Implemented by `hyInput` and
 * `hy-select`. Custom controls can implement it too, so `hy-field` can
 * label them and show their errors.
 */
export interface HyFieldControl {
  /** Composite controls own their inner surfaces and focus outlines. */
  readonly composite?: boolean;
  /** Id of the focusable element. */
  readonly id: Signal<string>;
  /** True when the field should show as invalid. */
  readonly invalid: Signal<boolean>;
  /** Unfiltered validity, for policies such as showing errors on submit. */
  readonly rawInvalid?: Signal<boolean>;
  readonly touched?: Signal<boolean>;
  readonly dirty?: Signal<boolean>;
  readonly pending?: Signal<boolean>;
  /** Whether the control has a value that needs a floating label. */
  readonly filled?: Signal<boolean>;
  /** First error message to show, if any. */
  readonly errorMessage: Signal<string | undefined>;
  readonly required: Signal<boolean>;
  readonly disabled: Signal<boolean>;
  /**
   * True when the control is a native labelable element (input, textarea,
   * select, button). Those get `<label for>`. Others rely on
   * `aria-labelledby`.
   */
  readonly labelable: boolean;
}

/** The field a control sits in. */
export interface HyFieldContext {
  readonly labelId: string;
  readonly hintId: string;
  readonly errorId: string;
  /** True while the field displays an error. */
  readonly errorShown: Signal<boolean>;
  /** Space-separated ids for `aria-describedby`. */
  readonly describedBy: Signal<string | null>;
  register(control: HyFieldControl): void;
}

/** Provided by `hy-field` to the control inside it. */
export const HY_FIELD = new InjectionToken<HyFieldContext>('HY_FIELD');

/** A host component's value contract for the optional classic forms adapter. */
export const ɵHY_FORMS_CONTROL = new InjectionToken<HyFormsControl<unknown>>('ɵHY_FORMS_CONTROL');

/** Reactive metadata from the optional classic forms adapter on the same host. */
export interface ɵHyClassicFormState {
  readonly invalid: boolean;
  readonly touched: boolean;
  readonly dirty: boolean;
  readonly pending: boolean;
  readonly required: boolean;
  readonly errorMessage?: string;
}

export const ɵHY_CLASSIC_FORM_STATE = new InjectionToken<Signal<ɵHyClassicFormState | null>>(
  'ɵHY_CLASSIC_FORM_STATE',
);

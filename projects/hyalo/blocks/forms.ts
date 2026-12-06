import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  model,
  output,
  signal,
} from '@angular/core';
import { FormField, email, form, required, submit } from '@angular/forms/signals';
import { HyField, HyInput, HY_TEXT_FIELD } from '@hyalo/angular/field';
import { HyOtp } from '@hyalo/angular/otp';
import {
  HY_DATE_ADAPTER,
  HyDatePicker,
  type HyDate,
  type HyDateAdapter,
} from '@hyalo/angular/dates-gregorian';
import { HyTimePicker } from '@hyalo/angular/time-picker';
import { HyNumberInput } from '@hyalo/angular/number-input';
import { HyPhoneInput } from '@hyalo/angular/phone-input';
import { HyMultiSelect } from '@hyalo/angular/multi-select';
import { HyFileUpload } from '@hyalo/angular/file-upload';
import { HySelectableCheckbox } from '@hyalo/angular/selectable-card';
import { HyButton } from '@hyalo/angular/button';
import { HyLocale, pickLocaleMessages, resolveLocale } from '@hyalo/angular/core';

/** Built-in text of the sign-in block. Pass any subset to `labels` to replace it. */
export interface HyAuthBlockLabels {
  readonly email: string;
  readonly password: string;
  readonly showPassword: string;
  readonly hidePassword: string;
  readonly code: string;
  readonly waiting: string;
  readonly signIn: string;
  readonly verify: string;
  readonly required: string;
  readonly invalidEmail: string;
}
const AUTH_MESSAGES = {
  en: {
    heading: 'Welcome back',
    email: 'Email',
    password: 'Password',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    code: 'Verification code',
    waiting: 'Waiting',
    signIn: 'Sign in',
    verify: 'Verify code',
    required: 'Enter a value.',
    invalidEmail: 'Enter a valid email address.',
  },
  fa: {
    heading: 'خوش آمدید',
    email: 'ایمیل',
    password: 'رمز عبور',
    showPassword: 'نمایش رمز عبور',
    hidePassword: 'پنهان کردن رمز عبور',
    code: 'کد تأیید',
    waiting: 'لطفاً صبر کنید',
    signIn: 'ورود',
    verify: 'تأیید کد',
    required: 'یک مقدار وارد کنید.',
    invalidEmail: 'یک ایمیل معتبر وارد کنید.',
  },
} satisfies Record<string, HyAuthBlockLabels & { readonly heading: string }>;

/** Built-in text of the booking block. Pass any subset to `labels` to replace it. */
export interface HyBookingBlockLabels {
  readonly date: string;
  readonly time: string;
  readonly timeHint: (timeZone: string) => string;
  readonly guests: string;
  readonly phone: string;
  readonly incomplete: string;
  readonly waiting: string;
  readonly request: string;
  readonly summaryHeading: string;
  readonly chooseDate: string;
  readonly chooseTime: string;
}
const BOOKING_MESSAGES = {
  en: {
    heading: 'Reserve a consultation',
    summary: 'The application confirms availability and final pricing.',
    date: 'Date',
    time: 'Time',
    timeHint: (timeZone) => 'Local time in ' + timeZone,
    guests: 'Guests',
    phone: 'Iranian mobile',
    incomplete:
      'Choose a date and time, enter a guest count, and provide an Iranian mobile number.',
    waiting: 'Waiting',
    request: 'Request booking',
    summaryHeading: 'Booking summary',
    chooseDate: 'Choose a date',
    chooseTime: 'Choose a time',
  },
  fa: {
    heading: 'رزرو مشاوره',
    summary: 'برنامه زمان آزاد و قیمت نهایی را تأیید می‌کند.',
    date: 'تاریخ',
    time: 'ساعت',
    timeHint: (timeZone) => 'به وقت ' + timeZone,
    guests: 'تعداد مهمان',
    phone: 'شمارهٔ موبایل ایران',
    incomplete:
      'تاریخ و ساعت را انتخاب کنید، تعداد مهمان را بنویسید و یک شمارهٔ موبایل ایران وارد کنید.',
    waiting: 'لطفاً صبر کنید',
    request: 'درخواست رزرو',
    summaryHeading: 'خلاصهٔ رزرو',
    chooseDate: 'تاریخ را انتخاب کنید',
    chooseTime: 'ساعت را انتخاب کنید',
  },
} satisfies Record<
  string,
  HyBookingBlockLabels & { readonly heading: string; readonly summary: string }
>;

/** Built-in text of the settings block. Pass any subset to `labels` to replace it. */
export interface HySettingsBlockLabels {
  readonly name: string;
  readonly teams: string;
  readonly reminders: string;
  readonly documents: string;
  readonly waiting: string;
  readonly save: string;
  readonly required: string;
}
const SETTINGS_MESSAGES = {
  en: {
    heading: 'Workspace settings',
    name: 'Workspace name',
    teams: 'Teams',
    reminders: 'Send appointment reminders',
    documents: 'Workspace documents',
    waiting: 'Waiting',
    save: 'Save settings',
    required: 'Enter a value.',
  },
  fa: {
    heading: 'تنظیمات فضای کار',
    name: 'نام فضای کار',
    teams: 'تیم‌ها',
    reminders: 'فرستادن یادآوری قرارها',
    documents: 'اسناد فضای کار',
    waiting: 'لطفاً صبر کنید',
    save: 'ذخیرهٔ تنظیمات',
    required: 'یک مقدار وارد کنید.',
  },
} satisfies Record<string, HySettingsBlockLabels & { readonly heading: string }>;

export interface HyAuthValue {
  readonly email: string;
  readonly password: string;
  readonly code: string;
}
@Component({
  selector: 'hy-auth-block',
  imports: [HY_TEXT_FIELD, HyOtp, HyButton, FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './auth-block.html',
  styleUrl: './form-block.css',
})
export class HyAuthBlock {
  /** Defaults to the localized "Welcome back". */
  readonly heading = input<string>();
  readonly verify = input(false);
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  /** Replaces the built-in text that has no input of its own. */
  readonly labels = input<Partial<HyAuthBlockLabels>>({});
  private readonly globalLocale = inject(HyLocale);
  protected readonly text = computed(() => {
    const messages = pickLocaleMessages(AUTH_MESSAGES, this.locale() || this.globalLocale.locale());
    return { ...messages, ...this.labels(), heading: this.heading() ?? messages.heading };
  });
  readonly pending = input(false);
  readonly error = input('');
  readonly value = model<HyAuthValue>({ email: '', password: '', code: '' });
  readonly requested = output<HyAuthValue>();
  protected readonly f = form(this.value, (p) => {
    const requiredMessage = (): string => this.text().required;
    required(p.email, { message: requiredMessage });
    email(p.email, { message: () => this.text().invalidEmail });
    required(p.password, { when: () => !this.verify(), message: requiredMessage });
    required(p.code, { when: () => this.verify(), message: requiredMessage });
  });
  protected send(event: Event): void {
    event.preventDefault();
    if (this.pending()) return;
    void submit(this.f, async () => {
      this.requested.emit({ ...this.value() });
    });
  }
}
export interface HyBookingValue {
  readonly date: HyDate | null;
  readonly time: string;
  readonly guests: number | null;
  readonly phone: string;
}
@Component({
  selector: 'hy-booking-block',
  imports: [HyField, HyDatePicker, HyTimePicker, HyNumberInput, HyPhoneInput, HyButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './booking-block.html',
  styleUrl: './form-block.css',
})
export class HyBookingBlock {
  /** Defaults to the localized "Reserve a consultation". */
  readonly heading = input<string>();
  readonly value = model<HyBookingValue>({ date: null, time: '', guests: 1, phone: '' });
  readonly adapter = input<HyDateAdapter<HyDate>>(inject(HY_DATE_ADAPTER));
  /** Formats the date picker and the guests count, and picks the text. Without it, dates and numbers stay English and the text follows the Hyalo locale. */
  readonly locale = input<string>();
  /** Replaces the built-in text that has no input of its own. */
  readonly labels = input<Partial<HyBookingBlockLabels>>({});
  private readonly globalLocale = inject(HyLocale);
  /** Dates keep the English format when the locale is not set, blank or invalid. */
  protected readonly dateLocale = computed(() => resolveLocale(this.locale()));
  readonly referenceDate = input<HyDate>('2026-01-01');
  readonly timeZone = input('Asia/Tehran');
  readonly slots = input<readonly { readonly value: string; readonly disabled?: boolean }[]>([]);
  /** Defaults to the localized "The application confirms availability and final pricing." */
  readonly summary = input<string>();
  readonly pending = input(false);
  readonly error = input('');
  readonly requested = output<HyBookingValue & { readonly timeZone: string }>();
  protected readonly attempted = signal(false);
  protected readonly text = computed(() => {
    const messages = pickLocaleMessages(
      BOOKING_MESSAGES,
      this.locale() || this.globalLocale.locale(),
    );
    return {
      ...messages,
      ...this.labels(),
      heading: this.heading() ?? messages.heading,
      summary: this.summary() ?? messages.summary,
    };
  });
  protected readonly ready = computed(() => {
    const { date, time, guests, phone } = this.value();
    return (
      !!date &&
      this.adapter().deserialize(date) !== undefined &&
      /^([01][0-9]|2[0-3]):[0-5][0-9]$/u.test(time) &&
      (this.slots().length === 0 ||
        this.slots().some((slot) => slot.value === time && !slot.disabled)) &&
      guests !== null &&
      Number.isInteger(guests) &&
      guests >= 1 &&
      guests <= 12 &&
      /^09[0-9]{9}$/u.test(phone)
    );
  });
  protected update<K extends keyof HyBookingValue>(key: K, value: HyBookingValue[K]): void {
    this.value.update((current) => ({ ...current, [key]: value }));
  }
  protected send(event: Event): void {
    event.preventDefault();
    this.attempted.set(true);
    if (this.ready() && !this.pending())
      this.requested.emit({ ...this.value(), timeZone: this.timeZone() });
  }
}
export interface HySettingsValue {
  readonly name: string;
  readonly teams: readonly string[];
  readonly reminders: boolean;
  readonly files: readonly File[];
}
@Component({
  selector: 'hy-settings-block',
  imports: [
    HyField,
    HyInput,
    HyMultiSelect,
    HyFileUpload,
    HySelectableCheckbox,
    HyButton,
    FormField,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './settings-block.html',
  styleUrl: './form-block.css',
})
export class HySettingsBlock {
  /** Defaults to the localized "Workspace settings". */
  readonly heading = input<string>();
  readonly value = model<HySettingsValue>({ name: '', teams: [], reminders: true, files: [] });
  readonly teams = input<readonly { readonly value: string; readonly label: string }[]>([]);
  readonly pending = input(false);
  readonly error = input('');
  readonly requested = output<HySettingsValue>();
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  /** Replaces the built-in text that has no input of its own. */
  readonly labels = input<Partial<HySettingsBlockLabels>>({});
  private readonly globalLocale = inject(HyLocale);
  protected readonly text = computed(() => {
    const messages = pickLocaleMessages(
      SETTINGS_MESSAGES,
      this.locale() || this.globalLocale.locale(),
    );
    return { ...messages, ...this.labels(), heading: this.heading() ?? messages.heading };
  });
  protected readonly f = form(this.value, (p) =>
    required(p.name, { message: () => this.text().required }),
  );
  protected send(event: Event): void {
    event.preventDefault();
    if (this.pending()) return;
    void submit(this.f, async () => {
      this.requested.emit({ ...this.value() });
    });
  }
}

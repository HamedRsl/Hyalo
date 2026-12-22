import {
  ChangeDetectionStrategy,
  Component,
  computed,
  afterRenderEffect,
  viewChild,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { HyLocale, ɵinjectLocaleMessages, resolveLocale, type HyAction } from '@hyalo/angular/core';
import { HyButton } from '@hyalo/angular/button';
import { HY_CARD_STACK } from '@hyalo/angular/card-stack';
import { HyNumericKeypad } from '@hyalo/angular/keypad';
import { HySlideConfirm } from '@hyalo/angular/slide-confirm';
import { HyBottomSheetHost, type HyBottomSheetConfig } from '@hyalo/angular/bottom-sheet';
import { HySegmentedProgress, type HyProgressStep } from '@hyalo/angular/meter';

interface MobileMessages {
  readonly walletHeading: string;
  readonly accounts: string;
  readonly loadingAccounts: string;
  readonly noAccounts: string;
  readonly retry: string;
  readonly unavailable: string;
  readonly transferHeading: string;
  readonly recipient: string;
  readonly amount: string;
  readonly confirmTransfer: string;
  readonly transferComplete: string;
  readonly sendingTransfer: string;
  readonly orderHeading: string;
  readonly updatingOrder: string;
}

/** Default text of the mobile blocks, picked by locale. Every value can be replaced by its input. */
export const HY_MOBILE_BLOCKS_MESSAGES = {
  en: {
    walletHeading: 'Wallet',
    accounts: 'Accounts',
    loadingAccounts: 'Loading accounts',
    noAccounts: 'No accounts yet',
    retry: 'Retry',
    unavailable: 'Unavailable',
    transferHeading: 'Send money',
    recipient: 'Recipient',
    amount: 'Amount',
    confirmTransfer: 'Confirm transfer',
    transferComplete: 'Transfer complete',
    sendingTransfer: 'Sending transfer',
    orderHeading: 'Track order',
    updatingOrder: 'Updating order',
  },
  fa: {
    walletHeading: 'کیف پول',
    accounts: 'حساب‌ها',
    loadingAccounts: 'در حال بارگیری حساب‌ها',
    noAccounts: 'هنوز حسابی وجود ندارد',
    retry: 'تلاش دوباره',
    unavailable: 'در دسترس نیست',
    transferHeading: 'انتقال پول',
    recipient: 'گیرنده',
    amount: 'مبلغ',
    confirmTransfer: 'تأیید انتقال',
    transferComplete: 'انتقال انجام شد',
    sendingTransfer: 'در حال انتقال',
    orderHeading: 'پیگیری سفارش',
    updatingOrder: 'در حال به‌روزرسانی سفارش',
  },
} satisfies Record<string, MobileMessages>;

export interface HyWalletAccount {
  readonly id: string;
  readonly label: string;
  readonly balance: number;
  readonly currency: string;
  readonly detail?: string;
}
@Component({
  selector: 'hy-wallet-block',
  imports: [HY_CARD_STACK, HyButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './wallet-block.html',
  styleUrl: './mobile.css',
})
export class HyWalletBlock {
  private readonly globalLocale = inject(HyLocale);
  /** Defaults to the localized "Wallet". */
  readonly heading = input<string>();
  /** Accessible name of the card stack. Defaults to the localized "Accounts". */
  readonly accountsLabel = input<string>();
  readonly accounts = input.required<readonly HyWalletAccount[]>();
  readonly actions = input<readonly HyAction[]>([]);
  readonly activeIndex = model(0);
  /** Formats balances and picks the default text. Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  readonly loading = input(false);
  readonly error = input('');
  /** Defaults to the localized "Loading accounts". */
  readonly loadingLabel = input<string>();
  /** Defaults to the localized "No accounts yet". */
  readonly emptyLabel = input<string>();
  /** Defaults to the localized "Retry". */
  readonly retryLabel = input<string>();
  /** Shown instead of a balance that is not a finite number. Defaults to the localized "Unavailable". */
  readonly unavailableLabel = input<string>();
  readonly selected = output<HyAction>();
  readonly retry = output<void>();
  /** Blank or invalid locales fall back to English, so formatting never throws. */
  private readonly effectiveLocale = computed(() =>
    resolveLocale(this.locale() || this.globalLocale.locale()),
  );
  private readonly localized = ɵinjectLocaleMessages(HY_MOBILE_BLOCKS_MESSAGES, () =>
    this.effectiveLocale(),
  );
  protected readonly text = computed(() => {
    const messages = this.localized();
    return {
      heading: this.heading() ?? messages.walletHeading,
      accounts: this.accountsLabel() ?? messages.accounts,
      loading: this.loadingLabel() ?? messages.loadingAccounts,
      empty: this.emptyLabel() ?? messages.noAccounts,
      retry: this.retryLabel() ?? messages.retry,
      unavailable: this.unavailableLabel() ?? messages.unavailable,
    };
  });
  protected readonly key = (account: HyWalletAccount): string => account.id;
  protected readonly cards = computed(() => {
    const formatters = new Map<string, Intl.NumberFormat>();
    const unavailable = this.localized().unavailable;
    return this.accounts().map((account) => {
      let format = formatters.get(account.currency);
      if (!format) {
        format = new Intl.NumberFormat(this.effectiveLocale(), {
          style: 'currency',
          currency: account.currency,
        });
        formatters.set(account.currency, format);
      }
      return {
        ...account,
        formatted: Number.isFinite(account.balance)
          ? format.format(account.balance)
          : (this.unavailableLabel() ?? unavailable),
      };
    });
  });
  protected choose(action: HyAction): void {
    if (!this.loading() && !action.disabled) this.selected.emit(action);
  }
}
export interface HyTransferRequest {
  readonly recipient: string;
  readonly amount: string;
}
@Component({
  selector: 'hy-transfer-block',
  imports: [HyNumericKeypad, HySlideConfirm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './transfer-block.html',
  styleUrl: './mobile.css',
})
export class HyTransferBlock {
  /** Defaults to the localized "Send money". */
  readonly heading = input<string>();
  readonly recipient = model('');
  readonly amount = model('');
  readonly currency = input('USD');
  /** Sets the keypad digits and picks the default text. Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  readonly state = input<'idle' | 'loading' | 'error' | 'success'>('idle');
  readonly error = input('');
  /** Defaults to the localized "Recipient". */
  readonly recipientLabel = input<string>();
  /** Defaults to the localized "Amount". */
  readonly amountLabel = input<string>();
  /** Defaults to the localized "Confirm transfer". */
  readonly confirmLabel = input<string>();
  /** Defaults to the localized "Transfer complete". */
  readonly successLabel = input<string>();
  /** Defaults to the localized "Sending transfer". */
  readonly loadingLabel = input<string>();
  private readonly localized = ɵinjectLocaleMessages(HY_MOBILE_BLOCKS_MESSAGES, () =>
    this.locale(),
  );
  protected readonly text = computed(() => {
    const messages = this.localized();
    return {
      heading: this.heading() ?? messages.transferHeading,
      recipient: this.recipientLabel() ?? messages.recipient,
      amount: this.amountLabel() ?? messages.amount,
      confirm: this.confirmLabel() ?? messages.confirmTransfer,
      success: this.successLabel() ?? messages.transferComplete,
      loading: this.loadingLabel() ?? messages.sendingTransfer,
    };
  });
  readonly submitted = output<HyTransferRequest>();
  protected readonly confirmed = model(false);
  private readonly confirmation = viewChild(HySlideConfirm);
  protected readonly valid = computed(
    () =>
      this.recipient().trim().length > 0 &&
      /^\d+(?:\.\d{0,2})?$/u.test(this.amount()) &&
      Number(this.amount()) > 0 &&
      Number.isFinite(Number(this.amount())),
  );
  constructor() {
    afterRenderEffect(() => {
      this.amount();
      this.recipient();
      if (this.state() === 'success') this.confirmation()?.value.set(true);
      else this.confirmation()?.reset();
    });
  }
  protected submit(): void {
    if (!this.valid() || this.state() === 'loading' || this.state() === 'success') return;
    this.submitted.emit({ recipient: this.recipient().trim(), amount: this.amount() });
  }
}
@Component({
  selector: 'hy-order-tracker-block',
  imports: [HyBottomSheetHost, HySegmentedProgress, HyButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './order-tracker-block.html',
  styleUrl: './mobile.css',
})
export class HyOrderTrackerBlock {
  readonly open = model(false);
  /** Defaults to the localized "Track order". */
  readonly heading = input<string>();
  readonly detail = input('');
  readonly steps = input.required<readonly HyProgressStep[]>();
  readonly options = input<HyBottomSheetConfig>({ breakpoints: [0.5, 1], initialBreakpoint: 0.5 });
  readonly loading = input(false);
  readonly error = input('');
  /** Defaults to the localized "Updating order". */
  readonly loadingLabel = input<string>();
  /** Defaults to the localized "Retry". */
  readonly retryLabel = input<string>();
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  readonly action = input<HyAction>();
  private readonly localized = ɵinjectLocaleMessages(HY_MOBILE_BLOCKS_MESSAGES, () =>
    this.locale(),
  );
  protected readonly text = computed(() => {
    const messages = this.localized();
    return {
      heading: this.heading() ?? messages.orderHeading,
      loading: this.loadingLabel() ?? messages.updatingOrder,
      retry: this.retryLabel() ?? messages.retry,
    };
  });
  readonly selected = output<HyAction>();
  readonly retry = output<void>();
}

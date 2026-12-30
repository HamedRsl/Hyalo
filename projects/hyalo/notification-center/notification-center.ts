import {
  ChangeDetectionStrategy,
  type TemplateRef,
  ElementRef,
  afterRenderEffect,
  signal,
  Component,
  computed,
  inject,
  input,
  model,
  output,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { ɵinjectLocaleMessages, HyLocale, resolveLocale, type HyTone } from '@hyalo/angular/core';
import { HyButton } from '@hyalo/angular/button';
import { HyEmptyState } from '@hyalo/angular/empty-state';

export const HY_NOTIFICATION_CENTER_MESSAGES = {
  en: {
    heading: 'Notifications',
    loadingLabel: 'Loading notifications',
    retryLabel: 'Retry',
    loadMoreLabel: 'Load more',
    allLabel: 'All',
    unreadLabel: 'Unread',
    readLabel: 'Mark as read',
    dismissLabel: 'Dismiss',
    markAllLabel: 'Mark all as read',
    clearLabel: 'Clear notifications',
    emptyLabel: 'No notifications',
  },
  fa: {
    heading: 'اعلان‌ها',
    loadingLabel: 'در حال بارگیری اعلان‌ها',
    retryLabel: 'تلاش دوباره',
    loadMoreLabel: 'بارگیری موارد بیشتر',
    allLabel: 'همه',
    unreadLabel: 'خوانده‌نشده',
    readLabel: 'علامت‌گذاری به‌عنوان خوانده‌شده',
    dismissLabel: 'بستن',
    markAllLabel: 'علامت‌گذاری همه به‌عنوان خوانده‌شده',
    clearLabel: 'پاک کردن اعلان‌ها',
    emptyLabel: 'اعلانی وجود ندارد',
  },
};

export interface HyNotification {
  readonly id: string;
  readonly title: string;
  readonly body?: string;
  readonly image?: string;
  readonly createdAt?: string;
  readonly read?: boolean;
  readonly tone?: HyTone;
  readonly actionLabel?: string;
  readonly href?: string;
  readonly dismissible?: boolean;
}
@Component({
  selector: 'hy-notification-card',
  imports: [HyButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './card.html',
  styleUrl: './notification-center.css',
  host: {
    '[attr.data-read]': 'notification().read ?? false',
    '[attr.data-tone]': 'notification().tone ?? "primary"',
    '[attr.role]': 'announce() ? "status" : null',
  },
})
export class HyNotificationCard {
  protected readonly localeMessages = ɵinjectLocaleMessages(HY_NOTIFICATION_CENTER_MESSAGES, () =>
    this.locale(),
  );
  private readonly globalLocale = inject(HyLocale);
  readonly notification = input.required<HyNotification>();
  readonly locale = input<string>();
  readonly timeZone = input('UTC');
  readonly announce = input(false);
  readonly disabled = input(false);
  readonly dateFormat = input<Intl.DateTimeFormatOptions>({
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  readonly readLabel = input<string>();
  readonly dismissLabel = input<string>();
  readonly readRequested = output<string>();
  readonly dismissed = output<string>();
  readonly action = output<string>();
  activate(event?: Event): void {
    if (this.disabled()) {
      event?.preventDefault();
      return;
    }
    this.action.emit(this.notification().id);
  }
  markRead(): void {
    if (!this.disabled() && !this.notification().read)
      this.readRequested.emit(this.notification().id);
  }
  dismiss(): void {
    if (!this.disabled() && this.notification().dismissible !== false)
      this.dismissed.emit(this.notification().id);
  }
  protected readonly time = computed(() => {
    const stamp = this.notification().createdAt;
    const date = stamp ? new Date(stamp) : null;
    return date && Number.isFinite(date.getTime())
      ? new Intl.DateTimeFormat(resolveLocale(this.locale() || this.globalLocale.locale()), {
          ...this.dateFormat(),
          timeZone: this.timeZone(),
        }).format(date)
      : '';
  });
}
@Component({
  selector: 'hy-notification-center',
  imports: [HyNotificationCard, HyButton, HyEmptyState, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notification-center.html',
  styleUrl: './notification-center.css',
})
export class HyNotificationCenter {
  protected readonly localeMessages = ɵinjectLocaleMessages(HY_NOTIFICATION_CENTER_MESSAGES, () =>
    this.locale(),
  );
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly globalLocale = inject(HyLocale);
  private readonly focusRecovery = signal<number | null>(null);
  /** The last bulk request, announced once the host has applied it. */
  private readonly bulkRequest = signal<'read' | 'clear' | null>(null);
  private readonly bulkFocus = signal(false);
  protected readonly announcement = computed(() => {
    const request = this.bulkRequest();
    const empty = !this.notifications().length;
    if (request === 'clear' && empty) return this.emptyLabel() ?? this.localeMessages().emptyLabel;
    if (request !== 'read' || empty || this.unread()) return '';
    const none = new Intl.NumberFormat(
      resolveLocale(this.locale() || this.globalLocale.locale()),
    ).format(0);
    return `${this.unreadLabel() ?? this.localeMessages().unreadLabel}: ${none}`;
  });
  constructor() {
    afterRenderEffect(() => {
      // A bulk request disables its own button, which would drop focus to the page.
      const done = this.bulkRequest() === 'clear' ? !this.notifications().length : !this.unread();
      if (!this.bulkFocus() || !(done || this.loading() || this.disabled())) return;
      this.bulkFocus.set(false);
      const document = this.element.ownerDocument;
      const active = document.activeElement;
      if (!active || active === document.body || active.matches(':disabled'))
        this.element.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    });
    afterRenderEffect(() => {
      this.visible();
      const index = this.focusRecovery();
      if (index === null) return;
      const cards = this.element.querySelectorAll<HTMLElement>('.notification-list > li');
      const card = cards[Math.min(index, cards.length - 1)];
      (
        card?.querySelector<HTMLElement>('button,a[href]') ??
        this.element.querySelector<HTMLElement>('h2')
      )?.focus();
      this.focusRecovery.set(null);
    });
  }
  request(id: string, kind: 'read' | 'dismiss'): void {
    const item = this.notifications().find((notification) => notification.id === id);
    if (
      this.disabled() ||
      this.loading() ||
      !item ||
      (kind === 'dismiss' && item.dismissible === false) ||
      (kind === 'read' && item.read)
    )
      return;
    const cards = [...this.element.querySelectorAll<HTMLElement>('.notification-list > li')];
    const index = cards.findIndex((card) =>
      card.contains(this.element.ownerDocument.activeElement),
    );
    if (index >= 0) this.focusRecovery.set(index);
    if (kind === 'read') this.readRequested.emit(id);
    else this.dismissed.emit(id);
  }
  readonly notifications = input.required<readonly HyNotification[]>();
  readonly heading = input<string>();
  readonly disabled = input(false);
  readonly loading = input(false);
  readonly error = input('');
  readonly loadingLabel = input<string>();
  readonly retryLabel = input<string>();
  readonly retryRequested = output<void>();
  readonly hasMore = input(false);
  readonly loadingMore = input(false);
  readonly loadMoreLabel = input<string>();
  readonly moreRequested = output<void>();
  readonly itemTemplate = input<TemplateRef<{ $implicit: HyNotification; index: number }>>();
  readonly dateFormat = input<Intl.DateTimeFormatOptions>({
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  requestMore(): void {
    if (!this.disabled() && !this.loading() && !this.loadingMore() && this.hasMore())
      this.moreRequested.emit();
  }
  requestMarkAllRead(): void {
    if (this.disabled() || this.loading() || !this.unread()) return;
    this.trackBulk('read');
    this.markAllRead.emit();
  }
  requestClear(): void {
    if (this.disabled() || this.loading() || !this.notifications().length) return;
    this.trackBulk('clear');
    this.cleared.emit();
  }
  private trackBulk(kind: 'read' | 'clear'): void {
    const footer = this.element.querySelector('footer');
    this.bulkRequest.set(kind);
    this.bulkFocus.set(!!footer?.contains(this.element.ownerDocument.activeElement));
  }
  /** Clicking plain content while the host is still working means the user has moved on. */
  protected footerBlur(event: FocusEvent): void {
    const button = event.target as HTMLElement;
    if (
      !event.relatedTarget &&
      !button.matches(':disabled') &&
      this.element.ownerDocument.hasFocus()
    )
      this.bulkFocus.set(false);
  }
  readonly filter = model<'all' | 'unread'>('all');
  readonly sort = input<'newest' | 'oldest' | 'none'>('newest');
  readonly locale = input<string>();
  readonly timeZone = input('UTC');
  readonly allLabel = input<string>();
  readonly unreadLabel = input<string>();
  readonly readLabel = input<string>();
  readonly dismissLabel = input<string>();
  readonly markAllLabel = input<string>();
  readonly clearLabel = input<string>();
  readonly emptyLabel = input<string>();
  readonly readRequested = output<string>();
  readonly dismissed = output<string>();
  readonly action = output<string>();
  readonly markAllRead = output<void>();
  readonly cleared = output<void>();
  protected readonly unread = computed(
    () => this.notifications().filter((item) => !item.read).length,
  );
  protected readonly visible = computed(() => {
    const rows = this.notifications().filter((item) => this.filter() === 'all' || !item.read);
    if (this.sort() === 'none') return rows;
    const epoch = (stamp?: string): number => {
      const value = stamp ? Date.parse(stamp) : 0;
      return Number.isFinite(value) ? value : 0;
    };
    return [...rows].sort(
      (a, b) => (epoch(a.createdAt) - epoch(b.createdAt)) * (this.sort() === 'oldest' ? 1 : -1),
    );
  });
}
export const HY_NOTIFICATIONS = [HyNotificationCenter, HyNotificationCard] as const;

import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  InjectionToken,
  afterNextRender,
  afterRenderEffect,
  computed,
  inject,
  input,
  model,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  definedLabels,
  HyLocale,
  resolveLocale,
  ɵinjectLocaleMessages,
  type HyLocaleMessages,
} from '@hyalo/angular/core';
import { HySelect } from '@hyalo/angular/select';
import type {
  Calendar,
  CalendarApi,
  CalendarOptions,
  EventInput,
  EventClickArg,
  DatesSetArg,
  DateSelectArg,
  EventDropArg,
  EventApi,
} from '@fullcalendar/core';
import type { DateClickArg, EventResizeDoneArg } from '@fullcalendar/interaction';
export type HySchedulerView = 'dayGridMonth' | 'timeGridWeek' | 'timeGridDay' | 'listWeek';
export interface HySchedulerViewOption {
  readonly value: string;
  readonly label: string;
}
export interface HySchedulerChange {
  readonly kind: 'drop' | 'resize';
  readonly event: EventApi;
  readonly previous: EventApi;
  readonly related: readonly EventApi[];
  readonly revert: () => void;
}
/** Built-in text of the scheduler. Pass any subset to `labels` to replace it. */
export interface HySchedulerLabels {
  readonly previous: string;
  /** Accessible name of the previous button. Defaults to `previous` when only that is replaced. */
  readonly previousRange: string;
  readonly today: string;
  readonly next: string;
  /** Accessible name of the next button. Defaults to `next` when only that is replaced. */
  readonly nextRange: string;
  readonly loadFailed: string;
  readonly retry: string;
}
interface SchedulerMessages extends HySchedulerLabels {
  readonly viewLabel: string;
  readonly agendaLabel: string;
  readonly emptyLabel: string;
  readonly loadingLabel: string;
}

type CalendarText = Pick<
  CalendarOptions,
  | 'allDayText'
  | 'noEventsText'
  | 'moreLinkText'
  | 'moreLinkHint'
  | 'timeHint'
  | 'eventHint'
  | 'closeHint'
  | 'navLinkHint'
  | 'weekText'
  | 'weekTextLong'
>;

type CalendarPack = Omit<CalendarText, 'moreLinkText' | 'moreLinkHint'> & {
  readonly moreLinkText?: string | ((count: number, digits: Intl.NumberFormat) => string);
  readonly moreLinkHint?: string | ((count: number, digits: Intl.NumberFormat) => string);
};

/** Text used by the scheduler toolbar and agenda. */
export const HY_SCHEDULER_MESSAGES: HyLocaleMessages<SchedulerMessages> = {
  en: {
    previous: 'Previous',
    previousRange: 'Previous calendar range',
    today: 'Today',
    next: 'Next',
    nextRange: 'Next calendar range',
    loadFailed: 'Calendar could not load.',
    retry: 'Retry',
    viewLabel: 'View',
    agendaLabel: 'Event summary',
    emptyLabel: 'No events',
    loadingLabel: 'Loading calendar',
  },
  fa: {
    previous: 'قبلی',
    previousRange: 'بازهٔ قبلی تقویم',
    today: 'امروز',
    next: 'بعدی',
    nextRange: 'بازهٔ بعدی تقویم',
    loadFailed: 'تقویم بارگیری نشد.',
    retry: 'تلاش دوباره',
    viewLabel: 'نما',
    agendaLabel: 'خلاصهٔ رویدادها',
    emptyLabel: 'رویدادی وجود ندارد',
    loadingLabel: 'در حال بارگیری تقویم',
  },
};

/** Names of the built-in view options. */
export const HY_SCHEDULER_VIEW_MESSAGES: HyLocaleMessages<Record<HySchedulerView, string>> = {
  en: {
    dayGridMonth: 'Month',
    timeGridWeek: 'Week',
    timeGridDay: 'Day',
    listWeek: 'Agenda',
  },
  fa: {
    dayGridMonth: 'ماه',
    timeGridWeek: 'هفته',
    timeGridDay: 'روز',
    listWeek: 'فهرست',
  },
};

/** Text inside the calendar. English leaves it to FullCalendar by default. */
export const HY_SCHEDULER_CALENDAR_MESSAGES: HyLocaleMessages<CalendarPack> = {
  en: {},
  fa: {
    allDayText: 'تمام روز',
    noEventsText: 'رویدادی برای نمایش وجود ندارد',
    moreLinkText: (count, digits) => `${digits.format(count)} مورد دیگر`,
    moreLinkHint: (count, digits) => `نمایش ${digits.format(count)} رویداد دیگر`,
    timeHint: 'زمان',
    eventHint: 'رویداد',
    closeHint: 'بستن',
    navLinkHint: 'رفتن به $0',
    weekText: 'هفته',
    weekTextLong: 'هفته',
  },
};
let engine: Promise<typeof import('./engine')> | undefined;
const loadEngine = (): Promise<typeof import('./engine')> =>
  (engine ??= import('./engine').catch((error: unknown) => {
    engine = undefined;
    throw error;
  }));
export const HY_SCHEDULER_LOADER = new InjectionToken<() => Promise<typeof import('./engine')>>(
  'HY_SCHEDULER_LOADER',
  { providedIn: 'root', factory: () => loadEngine },
);
@Component({
  selector: 'hy-scheduler',
  imports: [HySelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './scheduler.html',
  styleUrl: './scheduler.css',
})
export class HyScheduler {
  readonly label = input.required<string>();
  readonly events = input<readonly EventInput[]>([]);
  readonly options = input<CalendarOptions>({});
  readonly view = model<string>('dayGridMonth');
  readonly date = model<string | null>(null);
  /** Defaults to the Hyalo locale. */
  readonly locale = input<string>();
  readonly timeZone = input('local');
  readonly direction = input<'ltr' | 'rtl'>();
  readonly editable = input(false);
  readonly selectable = input(false);
  readonly disabled = input(false);
  readonly height = input<number | string>('auto');
  readonly showToolbar = input(true);
  /** Defaults to the localized "View". */
  readonly viewLabel = input<string>();
  /** Defaults to Month, Week, Day and Agenda, localized. */
  readonly views = input<readonly HySchedulerViewOption[]>();
  readonly showAgenda = input(true);
  /** Defaults to the localized "Event summary". */
  readonly agendaLabel = input<string>();
  /** Defaults to the localized "No events". */
  readonly emptyLabel = input<string>();
  /** Defaults to the localized "Loading calendar". */
  readonly loadingLabel = input<string>();
  /** Replaces any of the built-in text. */
  readonly labels = input<Partial<HySchedulerLabels>>({});
  readonly canChange = input<(change: HySchedulerChange) => boolean | Promise<boolean>>(() => true);
  readonly initialized = output<CalendarApi>();
  readonly rangeChanged = output<DatesSetArg>();
  readonly eventClicked = output<EventClickArg>();
  readonly dateClicked = output<DateClickArg>();
  readonly selected = output<DateSelectArg>();
  readonly eventChanged = output<HySchedulerChange>();
  readonly changeRejected = output<HySchedulerChange>();
  readonly loadingChanged = output<boolean>();
  readonly failed = output<unknown>();
  private readonly globalLocale = inject(HyLocale);
  private readonly load = inject(HY_SCHEDULER_LOADER);
  private readonly destroy = inject(DestroyRef);
  private readonly mount = viewChild.required<ElementRef<HTMLElement>>('mount');
  private calendar: Calendar | undefined;
  private enginePlugins: NonNullable<CalendarOptions['plugins']> = [];
  private revision = 0;
  private readonly pendingChanges = new Map<string, number>();
  private request = 0;
  protected readonly ready = signal(false);
  protected readonly status = signal<'loading' | 'ready' | 'error'>('loading');
  protected readonly title = signal('');
  protected readonly viewOptions = computed(() => {
    const options = this.text().views;
    const current = this.view();
    return options.some(({ value }) => value === current)
      ? options
      : [{ value: current, label: current }, ...options];
  });
  readonly pending = signal(0);
  /** Blank or invalid locales fall back to English. */
  protected readonly effectiveLocale = computed(() =>
    resolveLocale(this.locale() || this.globalLocale.locale()),
  );
  private readonly messages = ɵinjectLocaleMessages(HY_SCHEDULER_MESSAGES, this.effectiveLocale);
  private readonly viewMessages = ɵinjectLocaleMessages(
    HY_SCHEDULER_VIEW_MESSAGES,
    this.effectiveLocale,
  );
  private readonly calendarMessages = ɵinjectLocaleMessages(
    HY_SCHEDULER_CALENDAR_MESSAGES,
    this.effectiveLocale,
  );
  /** A FullCalendar locale pack for this language passed in `options.locales` keeps the text it defines; Hyalo fills in the rest, such as screen-reader hints. */
  private calendarText(options: CalendarOptions): CalendarText {
    const language = new Intl.Locale(this.effectiveLocale()).language;
    const pack = options.locales?.find(
      (item) => item.code.toLowerCase().split('-')[0] === language,
    );
    const calendar = this.localizedCalendarText();
    return pack
      ? (Object.fromEntries(
          Object.entries(calendar).filter(([key]) => !(key in pack)),
        ) as CalendarText)
      : calendar;
  }
  /** Built once per locale, so the count formatters keep their identity and options-by-reference checks do not see a change. */
  private readonly localizedCalendarText = computed<CalendarText>(() => {
    const { moreLinkText, moreLinkHint, ...text } = this.calendarMessages();
    const digits = new Intl.NumberFormat(this.effectiveLocale());
    return {
      ...text,
      ...(moreLinkText !== undefined && {
        moreLinkText:
          typeof moreLinkText === 'function'
            ? (count) => moreLinkText(count, digits)
            : moreLinkText,
      }),
      ...(moreLinkHint !== undefined && {
        moreLinkHint:
          typeof moreLinkHint === 'function'
            ? (count) => moreLinkHint(count, digits)
            : moreLinkHint,
      }),
    };
  });
  protected readonly text = computed(() => {
    const messages = this.messages(),
      labels = definedLabels(this.labels());
    return {
      ...messages,
      ...labels,
      previousRange: labels.previousRange ?? labels.previous ?? messages.previousRange,
      nextRange: labels.nextRange ?? labels.next ?? messages.nextRange,
      viewLabel: this.viewLabel() ?? messages.viewLabel,
      views:
        this.views() ??
        Object.entries(this.viewMessages()).map(([value, label]) => ({ value, label })),
      agendaLabel: this.agendaLabel() ?? messages.agendaLabel,
      emptyLabel: this.emptyLabel() ?? messages.emptyLabel,
      loadingLabel: this.loadingLabel() ?? messages.loadingLabel,
    };
  });
  protected readonly agenda = computed(() =>
    this.events()
      .filter((event) => typeof event.title === 'string')
      .map((event, index) => ({
        id: event.id ?? String(index),
        title: event.title ?? '',
        start:
          typeof event.start === 'string'
            ? event.start
            : event.start instanceof Date
              ? event.start.toISOString()
              : '',
        allDay: !!event.allDay,
      })),
  );
  private readonly calendarOptions = computed<CalendarOptions>(() => {
    const options = this.options();
    return {
      ...this.calendarText(options),
      ...options,
      events: [...this.events()],
      initialView: this.view(),
      initialDate: this.date() ?? undefined,
      locale: this.effectiveLocale(),
      timeZone: this.timeZone(),
      direction: this.direction(),
      editable: this.editable() && !this.disabled() && this.pending() === 0,
      selectable: this.selectable() && !this.disabled() && this.pending() === 0,
      height: this.height(),
      headerToolbar: false,
      datesSet: (arg) => {
        untracked(() => {
          this.title.set(arg.view.title);
          this.view.set(arg.view.type);
          if (this.calendar) this.date.set(this.calendar.getDate().toISOString());
          this.rangeChanged.emit(arg);
          options.datesSet?.(arg);
        });
      },
      eventAllow: (drop, event) =>
        !this.disabled() && this.pending() === 0 && (options.eventAllow?.(drop, event) ?? true),
      dateClick: (arg) => {
        if (!this.disabled()) {
          this.dateClicked.emit(arg);
          options.dateClick?.(arg);
        }
      },
      eventClick: (arg) => {
        if (!this.disabled()) {
          this.eventClicked.emit(arg);
          options.eventClick?.(arg);
        }
      },
      select: (arg) => {
        if (!this.disabled()) {
          this.selected.emit(arg);
          options.select?.(arg);
        }
      },
      eventDrop: (arg) => {
        void this.changed('drop', arg);
        options.eventDrop?.(arg);
      },
      eventResize: (arg) => {
        void this.changed('resize', arg);
        options.eventResize?.(arg);
      },
      loading: (loading) => {
        this.loadingChanged.emit(loading);
        options.loading?.(loading);
      },
      eventSourceFailure: (error) => {
        this.failed.emit(error);
        if (this.calendar) return options.eventSourceFailure?.call(this.calendar, error);
      },
    };
  });
  constructor() {
    afterNextRender(() => {
      this.ready.set(true);
      void this.initialize();
    });
    afterRenderEffect(() => {
      const options = this.calendarOptions();
      if (!this.ready()) return;
      untracked(() => {
        if (!this.calendar) return;
        const current = this.calendar;
        current.resetOptions({
          ...options,
          plugins: [...new Set([...this.enginePlugins, ...(options.plugins ?? [])])],
        });
        if (current.view.type !== this.view()) current.changeView(this.view());
        const date = this.date();
        if (date && current.getDate().getTime() !== new Date(date).getTime())
          current.gotoDate(date);
        current.updateSize();
      });
    });
    this.destroy.onDestroy(() => {
      this.revision++;
      this.pendingChanges.clear();
      this.calendar?.destroy();
      this.calendar = undefined;
    });
  }
  private async initialize(): Promise<void> {
    const revision = ++this.revision;
    this.status.set('loading');
    try {
      const engine = await this.load();
      if (this.destroy.destroyed || revision !== this.revision) return;
      const options = this.calendarOptions(),
        calendar = engine.createCalendar(this.mount().nativeElement, options);
      this.calendar = calendar;
      this.enginePlugins =
        engine.plugins ??
        (calendar.getOption('plugins') ?? []).filter(
          (plugin) => !options.plugins?.includes(plugin),
        );
      calendar.render();
      this.status.set('ready');
      this.title.set(calendar.view.title);
      this.initialized.emit(calendar);
    } catch (error) {
      if (!this.destroy.destroyed && revision === this.revision) {
        this.calendar?.destroy();
        this.calendar = undefined;
        this.status.set('error');
        this.failed.emit(error);
      }
    }
  }
  retry(): void {
    if (this.ready() && this.status() === 'error') void this.initialize();
  }
  private async changed(
    kind: 'drop' | 'resize',
    arg: EventDropArg | EventResizeDoneArg,
  ): Promise<void> {
    if (!arg.event.id || this.pending() > 0) {
      arg.revert();
      this.failed.emit(
        new Error('Editable events require unique IDs and a completed pending edit'),
      );
      return;
    }
    const events = this.events();
    const proposal = {
        kind,
        event: arg.event,
        previous: arg.oldEvent,
        related: arg.relatedEvents,
        revert: arg.revert,
      },
      key = arg.event.id || arg.event.startStr,
      request = ++this.request;
    this.pendingChanges.set(key, request);
    this.pending.set(this.pendingChanges.size);
    try {
      const allowed = !this.disabled() && (await this.canChange()(proposal));
      if (this.destroy.destroyed || this.pendingChanges.get(key) !== request) return;
      if (this.events() !== events) {
        arg.revert();
        return;
      }
      if (!allowed) {
        arg.revert();
        this.changeRejected.emit(proposal);
      } else this.eventChanged.emit(proposal);
    } catch (error) {
      if (!this.destroy.destroyed && this.pendingChanges.get(key) === request) {
        arg.revert();
        this.failed.emit(error);
      }
    } finally {
      if (!this.destroy.destroyed && this.pendingChanges.get(key) === request) {
        this.pendingChanges.delete(key);
        this.pending.set(this.pendingChanges.size);
      }
    }
  }
  getApi(): CalendarApi | undefined {
    return this.calendar;
  }
  next(): void {
    if (!this.disabled()) this.calendar?.next();
  }
  previous(): void {
    if (!this.disabled()) this.calendar?.prev();
  }
  today(): void {
    if (!this.disabled()) this.calendar?.today();
  }
  gotoDate(date: string): void {
    if (this.disabled()) return;
    this.date.set(date);
    this.calendar?.gotoDate(date);
  }
  changeView(view: string, date?: string): void {
    if (this.disabled()) return;
    this.view.set(view);
    if (date) this.date.set(date);
    this.calendar?.changeView(view, date);
  }
  refetchEvents(): void {
    this.calendar?.refetchEvents();
  }
  updateSize(): void {
    this.calendar?.updateSize();
  }
  protected chooseView(view: string | undefined): void {
    if (view !== undefined) this.changeView(view);
  }
}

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
import { ɵHyLazySelect } from '@hyalo/angular/lazy-select';
import type {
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
import { SchedulerEngine } from './internal/scheduler-engine';
import {
  agendaGroups,
  agendaRows,
  beforeOccurrenceEdit,
  datedEventChanged,
  datedEventSnapshot,
  inputAgendaRows,
  inputEventFingerprints,
  occurrenceEditDiscarded,
  overlappingOccurrencesChanged,
  resolvedEventFingerprints,
  revertSurvivingGroupInstances,
} from './internal/scheduler-events';
import type { AgendaGroup } from './internal/scheduler-events';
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
  imports: [ɵHyLazySelect],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './scheduler.html',
  styleUrls: ['../internal/compact-base.css', './scheduler.css'],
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
  private readonly engine = new SchedulerEngine();
  private revision = 0;
  private request = 0;
  private rangeRevision = 0;
  private readonly interactionSnapshots = new WeakMap<EventApi, readonly EventApi[]>();
  private readonly resolvedEvents = signal<readonly EventApi[] | null>(null);
  private readonly range = signal<DatesSetArg | null>(null);
  private pendingInput:
    | {
        readonly events: EventInput[];
        readonly ids: ReadonlySet<string>;
        readonly fingerprint: string;
        readonly configuredSources?: Pick<CalendarOptions, 'eventSources'>;
      }
    | undefined;
  private readonly suppliedEvents = computed(() => [...this.events()]);
  private readonly inputEvents = computed(() => {
    const events = this.suppliedEvents();
    const pending = this.pending() ? this.pendingInput : undefined;
    // Keep an unchanged affected source in place until the proposal settles.
    if (pending && inputEventFingerprints(events, pending.ids) === pending.fingerprint)
      return pending.events;
    return events;
  });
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
  protected readonly agenda = computed<readonly AgendaGroup[]>(() => {
    const events = this.resolvedEvents();
    const locale = this.effectiveLocale();
    const rows =
      events === null ? inputAgendaRows(this.events()) : agendaRows(events, this.range(), locale);
    return agendaGroups(rows, locale);
  });
  private readonly callbacks: CalendarOptions = {
    datesSet: (arg) =>
      untracked(() => {
        const previous = this.range();
        if (
          !previous ||
          previous.startStr !== arg.startStr ||
          previous.endStr !== arg.endStr ||
          previous.view.type !== arg.view.type
        )
          this.rangeRevision++;
        this.range.set(arg);
        this.title.set(arg.view.title);
        this.view.set(arg.view.type);
        if (this.engine.calendar) this.date.set(this.engine.calendar.getDate().toISOString());
        this.rangeChanged.emit(arg);
        this.options().datesSet?.(arg);
      }),
    eventsSet: (events) =>
      untracked(() => {
        this.resolvedEvents.set([...events]);
        this.options().eventsSet?.call(this.engine.calendar, events);
      }),
    eventAllow: (drop, event) =>
      !this.disabled() &&
      this.pending() === 0 &&
      (this.options().eventAllow?.(drop, event) ?? true),
    dateClick: (arg) => {
      if (!this.disabled()) {
        this.dateClicked.emit(arg);
        this.options().dateClick?.(arg);
      }
    },
    eventClick: (arg) => {
      if (!this.disabled()) {
        this.eventClicked.emit(arg);
        this.options().eventClick?.(arg);
      }
    },
    select: (arg) => {
      if (!this.disabled()) {
        this.selected.emit(arg);
        this.options().select?.(arg);
      }
    },
    eventDragStop: (arg) => {
      this.captureInteraction(arg.event);
      this.options().eventDragStop?.call(this.engine.calendar, arg);
    },
    eventResizeStop: (arg) => {
      this.captureInteraction(arg.event);
      this.options().eventResizeStop?.call(this.engine.calendar, arg);
    },
    eventDrop: (arg) => {
      void this.changed('drop', arg);
      this.options().eventDrop?.(arg);
    },
    eventResize: (arg) => {
      void this.changed('resize', arg);
      this.options().eventResize?.(arg);
    },
    loading: (loading) => {
      this.loadingChanged.emit(loading);
      this.options().loading?.(loading);
    },
    eventSourceFailure: (error) => {
      this.failed.emit(error);
      if (this.engine.calendar)
        return this.options().eventSourceFailure?.call(this.engine.calendar, error);
    },
  };
  private readonly calendarOptions = computed<CalendarOptions>(() => {
    const options = this.options();
    const enabled = !this.disabled() && this.pending() === 0;
    return {
      ...this.calendarText(options),
      ...options,
      ...(this.pending() ? this.pendingInput?.configuredSources : undefined),
      ...this.callbacks,
      events: this.inputEvents(),
      locale: this.effectiveLocale(),
      timeZone: this.timeZone(),
      direction: this.direction(),
      editable: this.editable() && enabled,
      selectable: this.selectable() && enabled,
      height: this.height(),
      headerToolbar: false,
    };
  });
  constructor() {
    afterNextRender(() => {
      this.ready.set(true);
      void this.initialize();
    });
    afterRenderEffect(() => {
      const options = this.calendarOptions();
      const view = this.view();
      const date = this.date();
      if (this.status() !== 'ready') return;
      untracked(() => this.engine.update(options, view, date));
    });
    this.destroy.onDestroy(() => {
      this.revision++;
      this.request++;
      this.engine.destroy();
    });
  }
  private async initialize(): Promise<void> {
    const revision = ++this.revision;
    this.status.set('loading');
    try {
      const module = await this.load();
      if (this.destroy.destroyed || revision !== this.revision) return;
      const calendar = this.engine.mount(
        module,
        this.mount().nativeElement,
        this.calendarOptions(),
        this.view(),
        this.date(),
      );
      this.status.set('ready');
      this.title.set(calendar.view.title);
      this.initialized.emit(calendar);
    } catch (error) {
      if (!this.destroy.destroyed && revision === this.revision) {
        this.engine.destroy();
        this.resolvedEvents.set(null);
        this.range.set(null);
        this.status.set('error');
        this.failed.emit(error);
      }
    }
  }
  retry(): void {
    if (this.ready() && this.status() === 'error') void this.initialize();
  }
  private captureInteraction(event: EventApi): void {
    if (!event.id || !event.groupId) return;
    // FullCalendar emits the stop event before applying the mutation, and passes the
    // same EventApi as oldEvent to the drop/resize callback. Capture the full group
    // here: relatedEvents in the change callback contains only post-edit values.
    const before = (this.engine.calendar?.getEvents() ?? []).filter(
      (candidate) => candidate.id === event.id || candidate.groupId === event.groupId,
    );
    this.interactionSnapshots.set(event, before);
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
    const ids = new Set([arg.event, ...arg.relatedEvents].map(({ id }) => id));
    const inputStamp = inputEventFingerprints(this.events(), ids);
    const resolvedEvents = (): readonly EventApi[] => this.engine.calendar?.getEvents?.() ?? [];
    const snapshot = (): string => resolvedEventFingerprints(resolvedEvents(), ids);
    const resolved = snapshot();
    const lookup = (id: string): EventApi | null =>
      this.engine.calendar?.getEventById?.(id) ?? null;
    const datedEvents = [...ids]
      .map((id) => datedEventSnapshot(lookup(id)))
      .filter((event) => event !== null);
    const recurringIds = new Set(
      [...ids].filter((id) => {
        const event = lookup(id);
        return event && !event.start;
      }),
    );
    const occurrences = resolvedEvents()
      .filter((event) => recurringIds.has(event.id))
      .map(datedEventSnapshot)
      .filter((event) => event !== null);
    const editedOccurrence = recurringIds.has(arg.event.id) ? datedEventSnapshot(arg.event) : null;
    const originalOccurrence = editedOccurrence ? datedEventSnapshot(arg.oldEvent) : null;
    const preInteraction = this.interactionSnapshots.get(arg.oldEvent);
    this.interactionSnapshots.delete(arg.oldEvent);
    const originals = preInteraction?.map(datedEventSnapshot).filter((event) => event !== null);
    const authoritativeOccurrences = originals
      ? originals.filter((event) => recurringIds.has(event.id))
      : beforeOccurrenceEdit(occurrences, editedOccurrence, originalOccurrence);
    const range = this.range();
    const rangeRevision = this.rangeRevision;
    const revertSurvivors = (): void => {
      if (preInteraction)
        revertSurvivingGroupInstances(
          preInteraction,
          arg.event,
          arg.relatedEvents,
          resolvedEvents(),
        );
    };
    const revert = (): void => {
      if (rangeRevision !== this.rangeRevision && preInteraction) {
        revertSurvivors();
        return;
      }
      // Range changes can already have discarded the optimistic occurrence. The engine's
      // original revert would merge its old instance into the rebuilt store a second time.
      if (
        rangeRevision !== this.rangeRevision &&
        arg.relatedEvents.length === 0 &&
        occurrenceEditDiscarded(authoritativeOccurrences, occurrences, resolvedEvents())
      )
        return;
      arg.revert();
    };
    const proposal: HySchedulerChange = {
      kind,
      event: arg.event,
      previous: arg.oldEvent,
      related: arg.relatedEvents,
      revert,
    };
    const request = ++this.request;
    const inputEvents = this.inputEvents();
    const inputIds = new Set(inputEvents.map(({ id }) => String(id ?? '')));
    // Defer unrelated source refreshes while an owned edit is being validated.
    const allFromInput = [...ids].every((id) => id !== '' && inputIds.has(id));
    this.pendingInput = {
      events: inputEvents,
      ids,
      fingerprint: inputStamp,
      configuredSources: allFromInput
        ? { eventSources: this.calendarOptions().eventSources }
        : undefined,
    };
    this.pending.set(1);
    const active = (): boolean => !this.destroy.destroyed && this.request === request;
    const stale = (): boolean =>
      inputStamp !== inputEventFingerprints(this.events(), ids) ||
      (rangeRevision === this.rangeRevision
        ? resolved !== snapshot()
        : datedEvents.some((event) => {
            const latest = lookup(event.id);
            const currentRange = this.range();
            const original = originals?.find(({ id }) => id === event.id);
            return (
              datedEventChanged(event, latest, range, currentRange) &&
              (!original || datedEventChanged(original, latest, range, currentRange))
            );
          }) || recurringOccurrencesChanged());
    const recurringOccurrencesChanged = (): boolean => {
      const latest = resolvedEvents();
      const currentRange = this.range();
      // Different sources in a group can independently retain an edit or regenerate
      // their original occurrences. Compare each series against both known versions.
      return [...recurringIds].some((id) => {
        const one = new Set([id]);
        return (
          overlappingOccurrencesChanged(
            occurrences.filter((event) => event.id === id),
            latest,
            one,
            range,
            currentRange,
          ) &&
          overlappingOccurrencesChanged(
            authoritativeOccurrences.filter((event) => event.id === id),
            latest,
            one,
            range,
            currentRange,
          )
        );
      });
    };
    try {
      const accepted = !this.disabled() && (await this.canChange()(proposal));
      if (!active()) return;
      // A stale group may mix refreshed authoritative data with still-live local edits.
      // Roll back only the latter on a veto; never emit success or rejection for stale data.
      if (stale()) {
        if (!accepted) revertSurvivors();
        return;
      }
      if (!accepted) {
        revert();
        this.changeRejected.emit(proposal);
      } else {
        this.eventChanged.emit(proposal);
      }
    } catch (error) {
      if (!active()) return;
      if (stale()) revertSurvivors();
      else revert();
      this.failed.emit(error);
    } finally {
      if (active()) {
        this.pendingInput = undefined;
        this.pending.set(0);
      }
    }
  }
  getApi(): CalendarApi | undefined {
    return this.engine.calendar;
  }
  next(): void {
    if (!this.disabled()) this.engine.calendar?.next();
  }
  previous(): void {
    if (!this.disabled()) this.engine.calendar?.prev();
  }
  today(): void {
    if (!this.disabled()) this.engine.calendar?.today();
  }
  gotoDate(date: string): void {
    if (this.disabled()) return;
    this.date.set(date);
    this.engine.calendar?.gotoDate(date);
  }
  changeView(view: string, date?: string): void {
    if (this.disabled()) return;
    this.view.set(view);
    if (date) this.date.set(date);
    this.engine.calendar?.changeView(view, date);
  }
  refetchEvents(): void {
    this.engine.calendar?.refetchEvents();
  }
  updateSize(): void {
    this.engine.calendar?.updateSize();
  }
  protected chooseView(view: string | null): void {
    if (view !== null) this.changeView(view);
  }
}

import type { Calendar, CalendarOptions, EventInput } from '@fullcalendar/core';

type EngineModule = typeof import('../engine');
const NO_EVENT_SOURCES: NonNullable<CalendarOptions['eventSources']> = [];

// The browser engine owns its DOM and event store. HyScheduler owns its public models.
export class SchedulerEngine {
  calendar: Calendar | undefined;
  private previous: CalendarOptions = {};
  private inputSource: ReturnType<Calendar['addEventSource']> | null = null;
  private inputSourceDefinition: { readonly events: EventInput[] } | null = null;
  private nativeSources = NO_EVENT_SOURCES;
  private plugins: NonNullable<CalendarOptions['plugins']> = [];

  mount(
    module: EngineModule,
    element: HTMLElement,
    options: CalendarOptions,
    view: string,
    date: string | null,
  ): Calendar {
    this.nativeSources = options.eventSources ?? NO_EVENT_SOURCES;
    const calendar = module.createCalendar(element, {
      ...this.nativeOptions(options),
      initialView: view,
      initialDate: date ?? undefined,
    });
    this.calendar = calendar;
    this.previous = options;
    this.plugins =
      module.plugins ??
      (calendar.getOption('plugins') ?? []).filter((plugin) => !options.plugins?.includes(plugin));
    if (typeof calendar.addEventSource === 'function')
      this.replaceInputSource(options.events as EventInput[]);
    calendar.render();
    return calendar;
  }

  update(options: CalendarOptions, view: string, date: string | null): void {
    const calendar = this.calendar;
    if (!calendar) return;

    const previous = this.previous;
    const previousSources = previous.eventSources ?? NO_EVENT_SOURCES;
    const currentSources = options.eventSources ?? NO_EVENT_SOURCES;
    // Computed options often recreate the outer array without replacing any source.
    // Keep the accepted reference so a simultaneous options reset leaves that source mounted.
    if (
      options.eventSources !== previous.eventSources &&
      currentSources.length === previousSources.length &&
      currentSources.every((source, index) => source === previousSources[index])
    ) {
      options = { ...options, eventSources: previous.eventSources };
    }
    const changed = [...new Set(Object.keys(previous).concat(Object.keys(options)))].filter(
      (key) => previous[key as keyof CalendarOptions] !== options[key as keyof CalendarOptions],
    );
    this.previous = options;

    const apply = (): void => {
      if (typeof calendar.addEventSource === 'function') {
        const configurationChanged = changed.some((key) => key !== 'events');
        if (configurationChanged) {
          if (changed.includes('eventSources')) this.reconcileSources(calendar, currentSources);
          calendar.resetOptions({
            ...this.nativeOptions(options),
            plugins: [...new Set([...this.plugins, ...(options.plugins ?? [])])],
          });
        }
        // FullCalendar's own events option handler can remove every other source.
        // Own a single input source; app and plugin sources stay mounted on input-only changes.
        if (changed.includes('events')) this.replaceInputSource(options.events as EventInput[]);
      } else if (changed.length) {
        calendar.resetOptions({
          ...options,
          plugins: [...new Set([...this.plugins, ...(options.plugins ?? [])])],
        });
      }
      const nextDate =
        date && calendar.getDate().getTime() !== new Date(date).getTime() ? date : undefined;
      if (calendar.view.type !== view) calendar.changeView(view, nextDate);
      else if (nextDate) calendar.gotoDate(nextDate);
    };
    if (calendar.batchRendering) calendar.batchRendering(apply);
    else apply();
  }

  private reconcileSources(
    calendar: Calendar,
    configured: NonNullable<CalendarOptions['eventSources']>,
  ): void {
    // getApi() can detach the input source. FullCalendar creates fresh wrappers and
    // anonymous sources share an empty public id, so compare the mounted source ids.
    const ownedId = this.inputSource?.internalEventSource.sourceId;
    if (
      this.inputSourceDefinition &&
      !calendar.getEventSources().some((source) => source.internalEventSource.sourceId === ownedId)
    ) {
      this.inputSource = null;
      this.inputSourceDefinition = null;
    }
    // Preserve the live source's raw reference. The object wrapper also avoids
    // FullCalendar's single-array source reuse when configured sources change.
    this.nativeSources = this.inputSourceDefinition
      ? [...configured, this.inputSourceDefinition]
      : configured;
  }

  private nativeOptions(options: CalendarOptions): CalendarOptions {
    // Reuse the last array given to FullCalendar unless the configured sources changed.
    // Reconciliation on an unrelated reset would remove sources added via CalendarApi.
    const native = { ...options, eventSources: this.nativeSources };
    delete native.events;
    return native;
  }

  private replaceInputSource(events: EventInput[]): void {
    this.inputSource?.remove();
    this.inputSourceDefinition = events.length ? { events } : null;
    this.inputSource = this.inputSourceDefinition
      ? (this.calendar?.addEventSource(this.inputSourceDefinition) ?? null)
      : null;
  }

  destroy(): void {
    this.calendar?.destroy();
    this.calendar = undefined;
    this.previous = {};
    this.plugins = [];
    this.inputSource = null;
    this.inputSourceDefinition = null;
    this.nativeSources = NO_EVENT_SOURCES;
  }
}

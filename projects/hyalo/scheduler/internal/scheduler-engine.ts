import type { Calendar, CalendarOptions, EventInput, EventSourceApi } from '@fullcalendar/core';

type EngineModule = typeof import('../engine');
const NO_EVENT_SOURCES: NonNullable<CalendarOptions['eventSources']> = [];

// The browser engine owns its DOM and event store. HyScheduler owns its public models.
export class SchedulerEngine {
  calendar: Calendar | undefined;
  private previous: CalendarOptions = {};
  private inputSource: EventSourceApi | null = null;
  private plugins: NonNullable<CalendarOptions['plugins']> = [];

  mount(
    module: EngineModule,
    element: HTMLElement,
    options: CalendarOptions,
    view: string,
    date: string | null,
  ): Calendar {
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
        const sourcesChanged = changed.includes('eventSources');
        if (sourcesChanged) {
          // FullCalendar can reuse the only array source for the new configured source.
          // Detach ours before the reset so we never remove its replacement.
          this.inputSource?.remove();
          this.inputSource = null;
        }
        if (configurationChanged) {
          calendar.resetOptions({
            ...this.nativeOptions(options),
            plugins: [...new Set([...this.plugins, ...(options.plugins ?? [])])],
          });
        }
        // FullCalendar's own events option handler can remove every other source.
        // Own a single input source; app and plugin sources stay mounted on input-only changes.
        if (changed.includes('events') || sourcesChanged)
          this.replaceInputSource(options.events as EventInput[]);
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

  private nativeOptions(options: CalendarOptions): CalendarOptions {
    const native = { ...options, eventSources: options.eventSources ?? NO_EVENT_SOURCES };
    delete native.events;
    return native;
  }

  private replaceInputSource(events: EventInput[]): void {
    this.inputSource?.remove();
    this.inputSource = events.length ? (this.calendar?.addEventSource(events) ?? null) : null;
  }

  destroy(): void {
    this.calendar?.destroy();
    this.calendar = undefined;
    this.previous = {};
    this.plugins = [];
    this.inputSource = null;
  }
}

# Scheduler

`HyScheduler` wraps FullCalendar's month, week, day and list views. Start with
read-only events. Turn on editing only after the application defines who can
edit, how it saves, and what it does on conflict.

## Install and render

Install these optional peers when using the scheduler:

```sh
npm install @fullcalendar/core@^6.1.22 @fullcalendar/daygrid@^6.1.22 @fullcalendar/timegrid@^6.1.22 @fullcalendar/list@^6.1.22 @fullcalendar/interaction@^6.1.22 @fullcalendar/luxon3@^6.1.22 luxon@^3
```

```ts
import { Component, signal } from '@angular/core';
import type { EventInput } from '@fullcalendar/core';
import { HyScheduler } from '@hyalo/angular/scheduler';

@Component({
  selector: 'app-team-schedule',
  imports: [HyScheduler],
  template: `
    <hy-scheduler
      label="Team calendar"
      [(date)]="date"
      [(view)]="view"
      [events]="events()"
      timeZone="Asia/Tehran"
      (eventClicked)="selected.set($event.event.title)"
    />
    <p role="status">{{ selected() }}</p>
  `,
})
export class TeamSchedule {
  readonly date = signal<string | null>('2026-11-18');
  readonly view = signal('dayGridMonth');
  readonly selected = signal('');
  readonly events = signal<readonly EventInput[]>([
    { id: 'release', title: 'Release window', start: '2026-11-20', allDay: true },
    { id: 'review', title: 'Review', start: '2026-11-18T10:00:00+03:30', end: '2026-11-18T11:00:00+03:30' },
  ]);
}
```

Dates without a time represent calendar days. For times representing instants,
use an ISO timestamp with an offset or UTC. An all-day `end` is exclusive:
`start: '2026-11-20', end: '2026-11-22'` covers November 20 and 21.
`timeZone` controls the calendar's presentation and is separate from
`locale` and `direction`. FullCalendar's grid remains Gregorian. Supplying
Persian translations or changing number formatting does not change month
boundaries to Jalali.

## Load data by visible range

For a small list, map your confirmed data into `[events]` with stable IDs.
For a large schedule, use the `rangeChanged` output and fetch
`startStr` through `endStr` (exclusive) for the reported `timeZone`.
Cancel an older request or ignore its result if it finishes after a newer
range. Keep loading, error and retry state in the app; do not treat a failed
request as an empty schedule.

Alternatively, pass `options.eventSources` for FullCalendar to load ranges.
It can use arrays or function sources and supports recurring definitions.
Deduplicate overlapping sources in your application: do not also pass the
same events through `[events]`. Use `options.eventsSet` when you need the
resolved engine events, `loadingChanged` for engine fetches, and `failed`
for load and source errors. Keep the options object and source references
stable unless configuration changes.

For example, set `options` to an object like this in a component with an
injected Angular `HttpClient`:

```ts
readonly options: CalendarOptions = {
  eventSources: [
    (range, done, failed) => {
      this.http.get<EventInput[]>('/api/team/events', {
        params: {
          start: range.startStr,
          end: range.endStr,
          timeZone: range.timeZone,
        },
      }).subscribe({ next: done, error: failed });
    },
  ],
};
```

Import `CalendarOptions` and `EventInput` as types from `@fullcalendar/core`.
The example assumes the endpoint returns trusted event-shaped data. Map and
validate a real backend response at the app's data boundary. Use an app-managed
range stream instead when you need request cancellation, caching or explicit
retry policies across multiple components.

## Accept, reject and persist edits

Supply a stable, unique ID for each editable event. Set `[editable]="true"`
and provide `[canChange]="canChange"` for move/resize. FullCalendar
previews the change while Hyalo waits for the decision. A false result
reverts a still-current proposal and emits `changeRejected`; an error is
reported through `failed`. Changes to affected events from authoritative
data take precedence over a stale proposal, which Hyalo drops without
rolling back newer data. In this case, `eventChanged` will not fire.
Unrelated `[events]` updates do not veto a proposal; they appear when the
pending decision settles so the in-progress event can retain its preview.
When an edit concerns only `[events]`, changes to the configured source list
also wait for the decision. Existing sources can still refresh during the edit.
Navigation leaves the decision pending. While the calendar stays on the same
range, Hyalo can compare resolved results from event sources. After navigation,
Hyalo compares non-recurring events by ID and externally sourced recurring
occurrences within dates both views cover. Occurrences outside that overlap
may legitimately differ. Reconcile the save result with the app's authoritative
event data after navigation.
Disabling interactions during a save leaves the in-flight decision active.

Persist through the application's data layer and include any related
events for a grouped edit. Choose one owner for writes. For example, return
the save result from `canChange`, then reconcile the canonical server data
after acceptance. Do not write again from `eventChanged` or the raw
`options.eventDrop` callback. Handle authorization and write conflicts on the
server; client checks are only for interaction feedback.

```ts
readonly canChange = async (change: HySchedulerChange): Promise<boolean> => {
  const events = [change.event, ...change.related];
  return this.scheduleApi.saveMove({
    kind: change.kind,
    events: events.map((event) => ({
      id: event.id,
      start: event.startStr,
      end: event.endStr || null,
    })),
  });
};
```

Import `HySchedulerChange` from `@hyalo/angular/scheduler`.
`scheduleApi` is your own service. Use its confirmed response to refresh
your event data after the callback completes. Multiple edits are serialized
by the scheduler while a decision is pending. For a keyboard-friendly
alternative to dragging, expose the same operation in an event form or
dialog owned by your app.

## Agenda, accessibility and SSR

The built-in collapsible summary uses the visible calendar range and
resolved events, including source results and expanded recurring occurrences.
It groups events by starting day and excludes background-only entries. The engine’s
active range is start-inclusive, end-exclusive. In a month grid this can
include the visible days before and after the month. All-day events and
recurring occurrences are included when they overlap the range. Its native disclosure can be toggled with the keyboard. Summary rows are
plain text; use the calendar or your own event controls for actions. Leave `showAgenda` on for a compact
summary, use the `listWeek` view for a full agenda, or set
`[showAgenda]="false"` if you supply your own. For custom day details, use
`eventClicked` or `dateClicked` to open your own dialog or mobile sheet
and return focus to the activating control when it closes.

The engine loads lazily in the browser. The server can render the shell
and a fallback from literal input events, but not remote source results
or recurring occurrences. Keep the same initial input, locale and zone
on the server and client. Use `getApi()` only after `initialized` when
you need an engine-specific feature. The normal Angular inputs and outputs
are preferred for state; call `updateSize()` after showing a calendar in
a previously hidden container if its dimensions need recalculation.

## Migration and recommended ownership

Existing inputs, models and outputs are unchanged. The summary now follows
the visible range after initialization, so use your own list for a
cross-range overview. Read resolved events with `getApi()?.getEvents()`
rather than reading the engine's `events` option, which is not the app
data contract. The list returned by `getEventSources()` may also contain
Hyalo's internal input source. Do not rely on source count or order. Keep canonical events, permissions, availability, network
state and saved preferences in the app. Keep view navigation, gestures
and provisional visual state in the scheduler. Derive custom agenda and
day views from the same authoritative event data instead of maintaining a
second copy.

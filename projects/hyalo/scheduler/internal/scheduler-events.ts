import type { DatesSetArg, EventApi, EventDropArg, EventInput } from '@fullcalendar/core';

export interface AgendaRow {
  id: string;
  title: string;
  dateTime: string;
  start: string;
  day?: string;
}
export interface AgendaGroup {
  key: string;
  day?: string;
  label?: string;
  rows: AgendaRow[];
}

export function agendaGroups(rows: readonly AgendaRow[], locale: string): AgendaGroup[] {
  const format = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeZone: 'UTC',
    calendar: 'gregory',
  });
  const groups = new Map<string, AgendaGroup>();
  for (const row of rows) {
    const key = row.day ?? '';
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        day: row.day,
        label: row.day ? format.format(new Date(row.day + 'T00:00:00Z')) : undefined,
        rows: [],
      };
      groups.set(key, group);
    }
    group.rows.push(row);
  }
  return [...groups.values()];
}

export function inputAgendaRows(events: readonly EventInput[]): AgendaRow[] {
  return events.flatMap((event, index) => {
    if (typeof event.title !== 'string') return [];
    const start =
      typeof event.start === 'string'
        ? event.start
        : event.start instanceof Date && Number.isFinite(event.start.getTime())
          ? event.start.toISOString()
          : '';
    return [{ id: String(index), title: event.title, dateTime: start, start }];
  });
}

export function agendaRows(
  events: readonly EventApi[],
  range: DatesSetArg | null,
  locale: string,
): AgendaRow[] {
  const clock = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false });
  return events
    .filter((event) => {
      if (
        !event.start ||
        !event.title ||
        event.display === 'background' ||
        event.display === 'inverse-background' ||
        event.display === 'none'
      )
        return false;
      if (!range?.start || !range.end) return true;
      return (
        event.start < range.end &&
        (event.end ? event.end > range.start : event.start >= range.start)
      );
    })
    .sort((left, right) => (left.start?.getTime() ?? 0) - (right.start?.getTime() ?? 0))
    .map((event, index) => {
      const day = event.startStr.slice(0, 10);
      // FullCalendar's string preserves its configured wall-clock date and time zone.
      const hour = Number(event.startStr.slice(11, 13));
      const minute = Number(event.startStr.slice(14, 16));
      return {
        id: JSON.stringify([event.id, event.startStr, index]),
        title: event.title,
        dateTime: event.startStr,
        day,
        start: event.allDay ? '' : clock.format(hour) + ':' + clock.format(minute),
      };
    });
}

function stamp(value: unknown, seen = new WeakSet<object>()): unknown {
  if (value instanceof Date) return value.toJSON();
  if (typeof value !== 'object' || value === null)
    return typeof value === 'bigint' ? String(value) : value;
  if (seen.has(value)) return '[Circular]';
  seen.add(value);
  const normalized = Array.isArray(value)
    ? value.map((item) => stamp(item, seen))
    : Object.fromEntries(
        Object.entries(value)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([key, item]) => [key, stamp(item, seen)]),
      );
  seen.delete(value);
  return normalized;
}

export function inputEventFingerprints(
  events: readonly EventInput[],
  ids: ReadonlySet<string>,
): string {
  return JSON.stringify(
    events
      .filter((event) => ids.has(String(event.id ?? '')))
      .map((event) => JSON.stringify(stamp(event)))
      .sort(),
  );
}

export function resolvedEventFingerprints(
  events: readonly EventApi[],
  ids: ReadonlySet<string>,
): string {
  return JSON.stringify(
    events
      .filter((event) => ids.has(event.id))
      .map(resolvedEventFingerprint)
      .sort(),
  );
}

function resolvedEventFingerprint(event: EventApi): string {
  return JSON.stringify([
    event.id,
    event.start?.getTime(),
    event.end?.getTime(),
    event.allDay,
    event.title,
    event.groupId,
    event.startEditable,
    event.durationEditable,
    event.display,
    stamp(event.extendedProps),
  ]);
}

interface DatedEvent {
  readonly id: string;
  readonly start: number;
  readonly end: number | undefined;
  readonly fingerprint: string;
}

export function datedEventSnapshot(event: EventApi | null | undefined): DatedEvent | null {
  // FullCalendar's getEventById returns a definition without a start for recurrence.
  return event?.start ? {
    id: event.id,
    start: event.start.getTime(),
    end: event.end?.getTime(),
    fingerprint: resolvedEventFingerprint(event),
  } : null;
}

/** Restore only the dragged occurrence, not every occurrence sharing its public ID. */
export function beforeOccurrenceEdit(
  occurrences: readonly DatedEvent[],
  edited: DatedEvent | null,
  original: DatedEvent | null,
): readonly DatedEvent[] {
  if (!edited || !original || edited.fingerprint === original.fingerprint) return occurrences;
  const index = occurrences.findIndex(({ fingerprint }) => fingerprint === edited.fingerprint);
  return index < 0
    ? occurrences
    : occurrences.map((event, position) => (position === index ? original : event));
}

/** Whether the engine has already discarded every optimistic change in a rebuilt range. */
export function occurrenceEditDiscarded(
  before: readonly DatedEvent[],
  edited: readonly DatedEvent[],
  current: readonly EventApi[],
): boolean {
  const count = (events: readonly DatedEvent[]): Map<string, number> => {
    const counts = new Map<string, number>();
    for (const { fingerprint } of events)
      counts.set(fingerprint, (counts.get(fingerprint) ?? 0) + 1);
    return counts;
  };
  const originals = count(before);
  const added = [...count(edited)].filter(
    ([fingerprint, total]) => total > (originals.get(fingerprint) ?? 0),
  );
  if (added.length === 0) return false;
  const latest = count(current.map(datedEventSnapshot).filter((event) => event !== null));
  return added.every(
    ([fingerprint]) => (latest.get(fingerprint) ?? 0) <= (originals.get(fingerprint) ?? 0),
  );
}

/**
 * FullCalendar's native revert merges the entire pre-edit store. After navigation,
 * restore only still-live optimistic instances; a recurring event may already have
 * been replaced with a fresh instance, even though its public event ID is unchanged.
 * The optional FullCalendar 6.1 peer exposes its store through the callback
 * event implementation. This adapter mirrors its native MERGE_EVENTS action
 * with a subset; it never replaces the store or touches unrelated events.
 */
export function revertSurvivingGroupInstances(
  before: readonly EventApi[],
  edited: EventDropArg['event'],
  related: readonly EventApi[],
  current: readonly EventApi[],
): void {
  type EngineEvent = EventDropArg['event'];
  type Instance = NonNullable<EngineEvent['_instance']>;
  const engineEvent = (event: EventApi): EngineEvent | undefined =>
    '_instance' in event && '_def' in event ? (event as EngineEvent) : undefined;
  const byInstance = (events: readonly EventApi[]): Map<string, EngineEvent> => {
    const result = new Map<string, EngineEvent>();
    for (const event of events) {
      const match = engineEvent(event);
      if (match?._instance) result.set(match._instance.instanceId, match);
    }
    return result;
  };
  if (typeof edited._context?.dispatch !== 'function' || !edited._instance) return;
  const originals = byInstance(before);
  const latest = byInstance(current);
  const instances: Record<string, Instance> = {};
  const defs: Record<string, EngineEvent['_def']> = {};
  for (const event of [edited, ...related]) {
    const optimistic = engineEvent(event);
    const id = optimistic?._instance?.instanceId;
    if (!id) continue;
    const original = originals.get(id);
    const live = latest.get(id);
    // A refetch can preserve the internal ID while replacing the instance object.
    // Avoid reverting fresh source data, even if it matches the optimistic value.
    if (
      !original?._instance ||
      !live ||
      live._instance !== optimistic._instance ||
      live._def !== optimistic._def
    )
      continue;
    instances[id] = original._instance;
    defs[original._def.defId] = original._def;
  }
  if (Object.keys(instances).length) {
    edited._context.dispatch({ type: 'MERGE_EVENTS', eventStore: { defs, instances } });
  }
}

/** Detect authoritative differences between resolved occurrences in the dates both views cover. */
export function overlappingOccurrencesChanged(
  before: readonly DatedEvent[],
  after: readonly EventApi[],
  ids: ReadonlySet<string>,
  previousRange: DatesSetArg | null,
  currentRange: DatesSetArg | null,
): boolean {
  if (!previousRange || !currentRange || ids.size === 0) return false;
  const start = Math.max(previousRange.start.getTime(), currentRange.start.getTime());
  const end = Math.min(previousRange.end.getTime(), currentRange.end.getTime());
  if (start >= end) return false;
  const compare = (events: readonly DatedEvent[]): string => JSON.stringify(
    events.filter((event) => intersects(event, start, end)).map((event) => event.fingerprint).sort(),
  );
  const current = after.filter((event) => ids.has(event.id))
    .map(datedEventSnapshot).filter((event) => event !== null);
  return compare(before) !== compare(current);
}

function intersects(event: DatedEvent, start: number, end: number): boolean {
  return event.start < end && (event.end === undefined ? event.start >= start : event.end > start);
}

export function datedEventChanged(
  before: DatedEvent,
  after: EventApi | null | undefined,
  previousRange: DatesSetArg | null,
  currentRange: DatesSetArg | null,
): boolean {
  if (after) return before.fingerprint !== resolvedEventFingerprint(after);
  if (!previousRange || !currentRange) return false;
  const start = Math.max(previousRange.start.getTime(), currentRange.start.getTime());
  const end = Math.min(previousRange.end.getTime(), currentRange.end.getTime());
  // A range source may legitimately omit the event once its dates leave the view.
  return start < end && intersects(before, start, end);
}

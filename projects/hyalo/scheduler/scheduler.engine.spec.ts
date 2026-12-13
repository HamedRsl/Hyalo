import type { Calendar, CalendarOptions, EventChangeArg, EventInput } from '@fullcalendar/core';
import { TestBed } from '@angular/core/testing';
import { getRelevantEvents } from '@fullcalendar/core/internal';
import { HyScheduler, HY_SCHEDULER_LOADER } from './scheduler';
import * as engine from './engine';
import timeGrid from '@fullcalendar/timegrid';

describe('HyScheduler real FullCalendar', () => {
  it('retains built-in plugins removed from redundant consumer options', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: HY_SCHEDULER_LOADER, useValue: async () => engine }],
    });
    const f = TestBed.createComponent(HyScheduler);
    f.componentRef.setInput('label', 'Team');
    f.componentRef.setInput('options', { plugins: [timeGrid] });
    await f.whenStable();
    f.componentRef.setInput('options', { plugins: [] });
    await f.whenStable();
    expect(() => f.componentInstance.changeView('timeGridWeek')).not.toThrow();
    f.destroy();
  });
  it('vetoes a real event proposal asynchronously and ignores completion after disposal', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: HY_SCHEDULER_LOADER, useValue: async () => engine }],
    });
    const f = TestBed.createComponent(HyScheduler);
    f.componentRef.setInput('label', 'Team');
    f.componentRef.setInput('date', '2026-11-18');
    f.componentRef.setInput('events', [{ id: 'one', title: 'Review', start: '2026-11-18' }]);
    let complete!: (allowed: boolean) => void;
    f.componentRef.setInput(
      'canChange',
      () => new Promise<boolean>((resolve) => (complete = resolve)),
    );
    await f.whenStable();
    const api = f.componentInstance.getApi()!;
    const event = api.getEventById('one')!;
    const revert = vi.fn();
    const rejected = vi.fn();
    const accepted = vi.fn();
    f.componentInstance.changeRejected.subscribe(rejected);
    f.componentInstance.eventChanged.subscribe(accepted);
    const drop = api.getOption('eventDrop')!;
    const arg = { event, oldEvent: event, relatedEvents: [], revert } as unknown as Parameters<
      typeof drop
    >[0];
    drop(arg);
    expect(f.componentInstance.pending()).toBe(1);
    complete(false);
    await Promise.resolve();
    await Promise.resolve();
    expect(revert).toHaveBeenCalledOnce();
    expect(rejected).toHaveBeenCalledOnce();
    expect(accepted).not.toHaveBeenCalled();
    drop(arg);
    f.destroy();
    complete(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(accepted).not.toHaveBeenCalled();
  });
  it('retains built-in views when reactive options reset the real engine', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: HY_SCHEDULER_LOADER, useValue: async () => engine }],
    });
    const f = TestBed.createComponent(HyScheduler);
    f.componentRef.setInput('label', 'Team');
    f.componentRef.setInput('date', '2026-11-18');
    await f.whenStable();
    const api = f.componentInstance.getApi()!;
    expect(api.view.type).toBe('dayGridMonth');
    f.componentRef.setInput('editable', true);
    await f.whenStable();
    f.componentInstance.changeView('timeGridWeek');
    await f.whenStable();
    expect(api.view.type).toBe('timeGridWeek');
    expect(f.nativeElement.querySelector('.fc-timegrid')).not.toBeNull();
    f.destroy();
    expect(f.nativeElement.querySelector('.fc-view-harness')).toBeNull();
  });
  it('labels the themed view selector and synchronizes it in both directions', async () => {
    TestBed.configureTestingModule({
      providers: [{ provide: HY_SCHEDULER_LOADER, useValue: async () => engine }],
    });
    const fixture = TestBed.createComponent(HyScheduler);
    fixture.componentRef.setInput('label', 'Team');
    fixture.componentRef.setInput('viewLabel', 'Calendar layout');
    fixture.componentRef.setInput('views', [
      { value: 'dayGridMonth', label: 'Monthly' },
      { value: 'timeGridWeek', label: 'Weekly' },
    ]);
    await fixture.whenStable();
    const select = fixture.nativeElement.querySelector(
      'button[role="combobox"]',
    ) as HTMLButtonElement;
    expect(select.getAttribute('aria-label')).toBe('Calendar layout');
    expect(select.textContent).toContain('Monthly');
    select.click();
    await fixture.whenStable();
    const weekly = Array.from(document.querySelectorAll<HTMLElement>('[role="option"]')).find(
      (option) => option.textContent?.includes('Weekly'),
    );
    expect(weekly).toBeDefined();
    weekly?.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.getApi()?.view.type).toBe('timeGridWeek');
    fixture.componentInstance.changeView('listWeek');
    await fixture.whenStable();
    expect(select.textContent).toContain('listWeek');
    expect(select.querySelector('hy-icon')?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('Scheduler source and mutation integration', () => {
  async function mount(events: EventInput[], options: CalendarOptions = {}) {
    TestBed.configureTestingModule({
      providers: [{ provide: HY_SCHEDULER_LOADER, useValue: async () => engine }],
    });
    const fixture = TestBed.createComponent(HyScheduler);
    fixture.componentRef.setInput('label', 'Team');
    fixture.componentRef.setInput('date', '2026-11-18');
    fixture.componentRef.setInput('timeZone', 'UTC');
    fixture.componentRef.setInput('events', events);
    fixture.componentRef.setInput('options', options);
    await fixture.whenStable();
    const api = fixture.componentInstance.getApi() as Calendar;
    return {
      fixture,
      api,
      agenda: () => fixture.nativeElement.querySelector('.agenda').textContent,
    };
  }

  it('keeps the calendar as eventsSet context and separates the agenda time and title', async () => {
    const eventsSet = vi.fn();
    const { fixture, api } = await mount(
      [{ id: 'meeting', title: '10 min standup', start: '2026-11-18T09:05:00Z' }],
      { eventsSet },
    );
    expect(eventsSet).toHaveBeenCalled();
    expect(eventsSet.mock.contexts.every((context) => context === api)).toBe(true);
    const row: HTMLElement = fixture.nativeElement.querySelector('.agenda-event');
    expect(row.textContent?.trim().replace(/\s+/gu, ' ')).toBe('09:05 10 min standup');
  });

  it('updates the visible summary and preserves other sources on input-only changes', async () => {
    const eventsSet = vi.fn();
    const loadEvents = vi.fn(async () => [
      { id: 'source', title: 'Remote event', start: '2026-11-19' },
    ]);
    const { fixture, api, agenda } = await mount(
      [
        { id: 'plain', title: 'Old input', start: '2026-11-18' },
        { id: 'outside', title: 'Outside view', start: '2027-01-18' },
      ],
      { eventSources: [loadEvents], eventsSet },
    );
    await vi.waitFor(() => expect(agenda()).toContain('Remote event'));
    expect(
      fixture.nativeElement.querySelector('.agenda-day time[datetime="2026-11-19"]'),
    ).not.toBeNull();
    expect(agenda()).not.toContain('Outside view');
    api.addEventSource([{ id: 'imperative', title: 'Other source', start: '2026-11-20' }]);
    const reset = vi.spyOn(api, 'resetOptions');
    const size = vi.spyOn(api, 'updateSize');
    fixture.componentRef.setInput('events', [
      { id: 'plain', title: 'New input', start: '2026-11-18' },
    ]);
    await fixture.whenStable();
    expect(reset).not.toHaveBeenCalled();
    expect(size).not.toHaveBeenCalled();
    expect(loadEvents).toHaveBeenCalledOnce();
    expect(agenda()).toContain('New input');
    expect(agenda()).toContain('Remote event');
    expect(agenda()).toContain('Other source');
    expect(eventsSet).toHaveBeenCalled();
    fixture.componentInstance.gotoDate('2027-01-18');
    await fixture.whenStable();
    expect(agenda()).not.toContain('Remote event');
  });

  it('retains imperative sources on unrelated resets before and after input replacement', async () => {
    const { fixture, api } = await mount([{ id: 'plain', title: 'Input', start: '2026-11-18' }]);
    api.addEventSource([{ id: 'imperative', title: 'Other source', start: '2026-11-20' }]);
    fixture.componentRef.setInput('editable', true);
    await fixture.whenStable();
    expect(api.getEventById('imperative')).not.toBeNull();

    // Deliberately reconcile configured sources before adding the next imperative source.
    fixture.componentRef.setInput('options', {
      eventSources: [[{ id: 'configured', title: 'Configured source', start: '2026-11-20' }]],
    });
    await fixture.whenStable();
    api.addEventSource([{ id: 'imperative-2', title: 'Other source', start: '2026-11-20' }]);
    fixture.componentRef.setInput('events', [
      { id: 'plain', title: 'New input', start: '2026-11-21' },
    ]);
    await fixture.whenStable();
    fixture.componentRef.setInput('editable', false);
    await fixture.whenStable();
    expect(api.getEventById('imperative-2')).not.toBeNull();
    expect(api.getEventById('configured')).not.toBeNull();
    expect(api.getEventById('plain')?.startStr).toBe('2026-11-21');
  });

  it('retains the input source when configured external sources change', async () => {
    const { fixture, api } = await mount([{ id: 'plain', title: 'Input', start: '2026-11-18' }], {
      eventSources: [[{ id: 'previous', title: 'Previous source', start: '2026-11-19' }]],
    });
    fixture.componentRef.setInput('options', {
      eventSources: [[{ id: 'fresh', title: 'Fresh source', start: '2026-11-19' }]],
    });
    await fixture.whenStable();
    expect(api.getEventById('plain')).not.toBeNull();
    expect(api.getEventById('fresh')).not.toBeNull();
    expect(api.getEventById('previous')).toBeNull();
    fixture.componentRef.setInput('options', {});
    await fixture.whenStable();
    expect(api.getEventById('plain')).not.toBeNull();
    expect(api.getEventById('fresh')).toBeNull();
  });

  it.each(['removeAllEventSources', 'event.source.remove'])(
    'does not restore a detached input after %s and a configured source change',
    async (operation) => {
      const { fixture, api, agenda } = await mount([
        { id: 'plain', title: 'Old input', start: '2026-11-18' },
      ]);
      if (operation === 'removeAllEventSources') api.removeAllEventSources();
      else {
        // An unrelated anonymous source must not be mistaken for the removed input.
        api.addEventSource([{ id: 'other', start: '2026-11-19' }]);
        api.getEventById('plain')!.source!.remove();
      }
      expect(api.getEventById('plain')).toBeNull();

      fixture.componentRef.setInput('options', {
        eventSources: [[{ id: 'configured', title: 'Configured', start: '2026-11-20' }]],
      });
      await fixture.whenStable();
      expect(api.getEventById('plain')).toBeNull();
      expect(api.getEventById('configured')).not.toBeNull();

      fixture.componentRef.setInput('events', [
        { id: 'plain', title: 'New input', start: '2026-11-21' },
      ]);
      await fixture.whenStable();
      const matching = api.getEvents().filter((event) => event.id === 'plain');
      expect(matching.map((event) => event.startStr)).toEqual(['2026-11-21']);
      expect(api.getEventSources()).toHaveLength(2);
      expect(agenda()).not.toContain('Old input');
      expect(agenda()).toContain('New input');
    },
  );

  it('replaces an already reconciled, detached input in the same update as new sources', async () => {
    const { fixture, api } = await mount([{ id: 'plain', start: '2026-11-18' }]);
    fixture.componentRef.setInput('options', {
      eventSources: [[{ id: 'old', start: '2026-11-19' }]],
    });
    await fixture.whenStable();
    api.getEventById('plain')!.source!.remove();
    fixture.componentRef.setInput('events', [{ id: 'plain', start: '2026-11-21' }]);
    fixture.componentRef.setInput('options', {
      eventSources: [[{ id: 'fresh', start: '2026-11-20' }]],
    });
    await fixture.whenStable();
    expect(api.getEvents().map((event) => event.id).sort()).toEqual(['fresh', 'plain']);
    expect(api.getEventById('plain')?.startStr).toBe('2026-11-21');
  });

  it('keeps the first configured array alongside the owned input source', async () => {
    const { fixture, api, agenda } = await mount([
      { id: 'plain', title: 'Input event', start: '2026-11-18' },
    ]);
    expect(api.getEventSources()).toHaveLength(1);
    fixture.componentRef.setInput('options', {
      eventSources: [[{ id: 'source', title: 'Configured event', start: '2026-11-19' }]],
    });
    await fixture.whenStable();
    expect(api.getEventSources()).toHaveLength(2);
    expect(api.getEventById('source')).not.toBeNull();
    expect(agenda()).toContain('Input event');
    expect(agenda()).toContain('Configured event');
  });

  async function pendingDrop(
    initial: EventInput[],
    {
      relatedId,
      moveLastOccurrence,
      options,
      eventId = 'primary',
    }: {
      relatedId?: string;
      eventId?: string;
      moveLastOccurrence?: boolean;
      options?: CalendarOptions;
    } = {},
  ) {
    const { fixture, api } = await mount(initial, options);
    await vi.waitFor(() => expect(api.getEventById(eventId)).not.toBeNull());
    const accepted = vi.fn();
    const rejected = vi.fn();
    const revert = vi.fn();
    fixture.componentInstance.eventChanged.subscribe(accepted);
    fixture.componentInstance.changeRejected.subscribe(rejected);
    let resolve!: (approved: boolean) => void;
    fixture.componentRef.setInput(
      'canChange',
      () => new Promise<boolean>((done) => (resolve = done)),
    );
    const event = moveLastOccurrence
      ? api
          .getEvents()
          .filter((item) => item.id === eventId)
          .at(-1)!
      : api.getEventById(eventId)!;
    const oldEvent = api
      .getEvents()
      .find((item) => item.id === event.id && item.startStr === event.startStr)!;
    if (moveLastOccurrence) event.moveDates({ days: 1 });
    const related = relatedId ? [api.getEventById(relatedId)!] : [];
    api.getOption('eventDrop')!({
      event,
      oldEvent,
      relatedEvents: related,
      revert,
    } as unknown as Parameters<NonNullable<CalendarOptions['eventDrop']>>[0]);
    return { fixture, api, accepted, rejected, revert, resolve };
  }

  const primary = { id: 'primary', title: 'Main', start: '2026-11-18' };

  it('preserves a pending move when equivalent source arrays are rebuilt', async () => {
    const source = vi.fn(async () => []);
    const { fixture, api, accepted, revert, resolve } = await pendingDrop([primary], {
      moveLastOccurrence: true,
      options: { eventSources: [source], dayMaxEvents: 2 },
    });
    const moved = api.getEventById('primary')?.startStr;
    expect(moved).toBe('2026-11-19');
    fixture.componentRef.setInput('options', { eventSources: [source], dayMaxEvents: 3 });
    await fixture.whenStable();
    expect(api.getEventById('primary')?.startStr).toBe(moved);
    expect(source).toHaveBeenCalledOnce();
    resolve(true);
    await fixture.whenStable();
    expect(accepted).toHaveBeenCalledOnce();
    expect(revert).not.toHaveBeenCalled();
  });

  it.each([
    { rawId: 'primary', eventId: 'primary' },
    { rawId: 0, eventId: '0' },
  ])(
    'preserves an owned move after deferred source reset (id=$rawId)',
    async ({ rawId, eventId }) => {
      // A numeric ID can come from untyped JSON; FullCalendar normalizes it to a string.
      const input = { ...primary, id: rawId } as EventInput;
      const { fixture, api, accepted, revert, resolve } = await pendingDrop([input], {
        eventId,
        moveLastOccurrence: true,
      });
      const moved = api.getEventById(eventId)?.startStr;
      expect(moved).toBe('2026-11-19');
      fixture.componentRef.setInput('options', {
        eventSources: [[{ id: 'outside', title: 'Unrelated', start: '2026-11-20' }]],
      });
      await fixture.whenStable();
      expect(api.getEventById(eventId)?.startStr).toBe(moved);
      expect(api.getEventById('outside')).toBeNull();

      resolve(true);
      await fixture.whenStable();
      expect(accepted).toHaveBeenCalledOnce();
      expect(revert).not.toHaveBeenCalled();
      await vi.waitFor(() => expect(api.getEventById('outside')).not.toBeNull());
      expect(api.getEventById(eventId)?.startStr).toBe(moved);
      expect(api.getEvents().filter(({ id }) => id === eventId)).toHaveLength(1);

      // Later authoritative input still replaces the accepted local move.
      fixture.componentRef.setInput('events', [{ ...input, start: '2026-11-21' }]);
      await fixture.whenStable();
      expect(api.getEventById(eventId)?.startStr).toBe('2026-11-21');
      expect(api.getEventById('outside')).not.toBeNull();
    },
  );

  it('preserves an accepted recurring occurrence without flattening its series', async () => {
    const { fixture, api, accepted, resolve } = await pendingDrop(
      [{ id: 'primary', title: 'Weekly', daysOfWeek: [3] }],
      { moveLastOccurrence: true },
    );
    const starts = () =>
      api.getEvents().filter(({ id }) => id === 'primary').map(({ startStr }) => startStr).sort();
    const moved = starts();
    expect(moved.length).toBeGreaterThan(1);
    expect(moved).toContain('2026-12-10');

    fixture.componentRef.setInput('options', {
      eventSources: [[{ id: 'outside', title: 'Unrelated', start: '2026-11-20' }]],
    });
    await fixture.whenStable();
    resolve(true);
    await fixture.whenStable();

    expect(accepted).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(api.getEventById('outside')).not.toBeNull());
    expect(starts()).toEqual(moved);
  });

  it('settles when a time zone update only reformats the same moved instant', async () => {
    const event = {
      ...primary,
      start: '2026-11-18T14:00:00Z',
      end: '2026-11-18T14:30:00Z',
    };
    const { fixture, api, accepted, revert, resolve } = await pendingDrop([event], {
      moveLastOccurrence: true,
    });
    const prior = api.getEventById('primary')!;
    const start = prior.start?.getTime();
    const end = prior.end?.getTime();
    const label = prior.startStr;
    fixture.componentRef.setInput('timeZone', 'America/New_York');
    await fixture.whenStable();
    const updated = api.getEventById('primary')!;
    expect(updated.start?.getTime()).toBe(start);
    expect(updated.end?.getTime()).toBe(end);
    expect(updated.startStr).not.toBe(label);
    resolve(true);
    await fixture.whenStable();
    expect(accepted).toHaveBeenCalledOnce();
    expect(revert).not.toHaveBeenCalled();
  });

  it('does not discard an approved proposal because unrelated inputs refreshed', async () => {
    const { fixture, accepted, revert, resolve } = await pendingDrop([primary]);
    fixture.componentRef.setInput('events', [
      { ...primary },
      { id: 'unrelated', title: 'Refreshed', start: '2026-11-18' },
    ]);
    await fixture.whenStable();
    resolve(true);
    await fixture.whenStable();
    expect(accepted).toHaveBeenCalledOnce();
    expect(revert).not.toHaveBeenCalled();
  });

  it('does not roll back an authoritative update to a related event', async () => {
    const related = { id: 'related', title: 'Related', start: '2026-11-19' };
    const { fixture, api, accepted, rejected, revert, resolve } = await pendingDrop(
      [primary, related],
      { relatedId: 'related' },
    );
    fixture.componentRef.setInput('events', [primary, { ...related, start: '2026-11-21' }]);
    await fixture.whenStable();
    resolve(false);
    await fixture.whenStable();
    expect(api.getEventById('related')?.startStr).toBe('2026-11-21');
    expect(accepted).not.toHaveBeenCalled();
    expect(rejected).not.toHaveBeenCalled();
    expect(revert).not.toHaveBeenCalled();
  });

  it.each([true, false])('settles a recurring proposal after range navigation (%s)', async (approved) => {
    const { fixture, api, accepted, rejected, revert, resolve } = await pendingDrop(
      [{ id: 'primary', title: 'Weekly', daysOfWeek: [3], startTime: '10:00' }],
      { moveLastOccurrence: true },
    );
    const occurrences = api.getEvents().map((event) => event.startStr);
    expect(occurrences).toContain('2026-12-10T10:00:00Z');
    fixture.componentInstance.next();
    await fixture.whenStable();
    expect(api.getEvents().map((event) => event.startStr)).not.toEqual(occurrences);

    resolve(approved);
    await fixture.whenStable();
    expect(accepted).toHaveBeenCalledTimes(approved ? 1 : 0);
    expect(rejected).toHaveBeenCalledTimes(approved ? 0 : 1);
    expect(revert).not.toHaveBeenCalled();
    expect(api.getEvents().filter((event) => event.startStr === '2026-12-09T10:00:00Z')).toHaveLength(1);
  });

  it('settles a recurring proposal after changing the calendar view', async () => {
    const { fixture, api, accepted, resolve } = await pendingDrop([
      { id: 'primary', title: 'Weekly', daysOfWeek: [3], startTime: '10:00' },
    ]);
    fixture.componentInstance.changeView('timeGridWeek');
    await fixture.whenStable();
    expect(api.view.type).toBe('timeGridWeek');
    resolve(true);
    await fixture.whenStable();
    expect(accepted).toHaveBeenCalledOnce();
  });

  it('settles a proposal when navigating refetches events for a different range', async () => {
    const source = vi.fn(async () => [primary]);
    const { fixture, api, accepted, resolve } = await pendingDrop([], {
      options: { eventSources: [source] },
    });
    source.mockResolvedValue([]);
    fixture.componentInstance.next();
    await vi.waitFor(() => expect(api.getEventById('primary')).toBeNull());
    resolve(true);
    await fixture.whenStable();
    expect(accepted).toHaveBeenCalledOnce();
  });

  it('keeps an authoritative refetch in the current range', async () => {
    const source = vi.fn(async () => [primary]);
    const { fixture, api, accepted, revert, resolve } = await pendingDrop([], {
      options: { eventSources: [source] },
    });
    source.mockResolvedValue([{ ...primary, start: '2026-11-21' }]);
    api.refetchEvents();
    await vi.waitFor(() => expect(api.getEventById('primary')?.startStr).toBe('2026-11-21'));
    resolve(true);
    await fixture.whenStable();
    expect(accepted).not.toHaveBeenCalled();
    expect(revert).not.toHaveBeenCalled();
  });

  it.each(['2026-12-10', null])(
    'keeps a refetch that changes an event in overlapping ranges (%s)',
    async (updatedDate) => {
      const event = { ...primary, start: '2026-12-09' };
      const source = vi.fn(async () => [event]);
      const { fixture, api, accepted, revert, resolve } = await pendingDrop([], {
        options: { eventSources: [source] },
      });
      expect(api.view.activeEnd.getTime()).toBeGreaterThan(Date.parse(event.start));
      source.mockResolvedValue(updatedDate ? [{ ...event, start: updatedDate }] : []);
      fixture.componentInstance.next();
      expect(api.view.activeStart.getTime()).toBeLessThan(Date.parse(event.start));
      await vi.waitFor(() =>
        expect(api.getEventById('primary')?.startStr ?? null).toBe(updatedDate),
      );
      resolve(true);
      await fixture.whenStable();
      expect(accepted).not.toHaveBeenCalled();
      expect(revert).not.toHaveBeenCalled();
    },
  );

  const weeklyOccurrence = {
    id: 'primary',
    title: 'Weekly',
    daysOfWeek: [3],
    startTime: '10:00',
  };

  it.each([
    ['array', 'month', true],
    ['function', 'month', true],
    ['function', 'week', true],
    ['array', 'week', false],
  ] as const)(
    'settles an unchanged external %s source in the new %s view (%s)',
    async (kind, view, approved) => {
      const source = kind === 'array' ? [weeklyOccurrence] : vi.fn(async () => [weeklyOccurrence]);
      const { fixture, api, accepted, rejected, revert, resolve } = await pendingDrop([], {
        moveLastOccurrence: true,
        options: { eventSources: [source] },
      });
      expect(api.getEvents().map((item) => item.startStr)).toContain('2026-12-10T10:00:00Z');
      if (view === 'week') fixture.componentInstance.changeView('timeGridWeek', '2026-12-09');
      else fixture.componentInstance.next();
      await vi.waitFor(() =>
        expect(api.getEvents().map((item) => item.startStr)).toContain('2026-12-09T10:00:00Z'),
      );
      resolve(approved);
      await fixture.whenStable();
      expect(accepted).toHaveBeenCalledTimes(approved ? 1 : 0);
      expect(rejected).toHaveBeenCalledTimes(approved ? 0 : 1);
      // The engine already restored the occurrence while rebuilding the range.
      expect(revert).not.toHaveBeenCalled();
      expect(
        api.getEvents().filter((item) => item.startStr === '2026-12-09T10:00:00Z'),
      ).toHaveLength(1);
    },
  );

  it.each([
    ['drop', true, false, 'external', undefined],
    ['drop', false, false, 'external', undefined],
    ['drop', true, true, 'external', undefined],
    ['resize', true, false, 'external', undefined],
    ['drop', false, false, 'input', undefined],
    ['drop', false, false, 'mixed-recurring', undefined],
    ['drop', false, false, 'mixed-fixed', undefined],
    ['drop', false, false, 'external-fixed', undefined],
    ['drop', false, false, 'mixed-fixed', 'changed'],
    ['drop', false, false, 'mixed-fixed', 'removed'],
    ['drop', false, false, 'mixed-fixed', 'error'],
    ['drop', false, false, 'mixed-fixed', 'same-range'],
    ['drop', false, false, 'mixed-fixed', 'disabled'],
    ['drop', true, false, 'mixed-fixed', 'changed'],
  ] as const)(
    'settles a grouped recurring %s (approved=%s, refetched=%s, source=%s, refresh=%s)',
    async (kind, approved, refetched, sourceKind, refreshedPrimary) => {
      const first = { ...weeklyOccurrence, groupId: 'series', endTime: '11:00' };
      const secondRecurring = { ...first, id: 'secondary', startTime: '13:00', endTime: '14:00' };
      const second = sourceKind.endsWith('fixed') ? {
        id: 'secondary', title: 'Fixed', groupId: 'series',
        start: '2026-12-09T13:00:00Z', end: '2026-12-09T14:00:00Z',
      } : secondRecurring;
      const inputs = sourceKind === 'input' ? [first, second] :
        sourceKind.startsWith('mixed') ? [second] : [];
      const source = vi.fn(async () => inputs.length ? [first] : [first, second]);
      const unrelated = vi.fn(async () => [
        { id: 'outside', title: 'Unrelated', start: '2026-12-09' },
      ]);
      const onStop = vi.fn();
      const { fixture, api } = await mount(inputs, {
        eventSources: sourceKind === 'input' ? [] : [{ id: 'group', events: source }, { id: 'unrelated', events: unrelated }],
        eventDragStop: onStop,
        eventResizeStop: onStop,
      });
      const starts = () => api.getEvents().map((item) => item.startStr);
      await vi.waitFor(() => expect(starts()).toContain('2026-12-09T13:00:00Z'));

      const accepted = vi.fn();
      const rejected = vi.fn();
      const failed = vi.fn();
      const error = new Error('Review failed');
      fixture.componentInstance.eventChanged.subscribe(accepted);
      fixture.componentInstance.changeRejected.subscribe(rejected);
      fixture.componentInstance.failed.subscribe(failed);
      let resolve!: (approved: boolean) => void;
      let fail!: (cause: Error) => void;
      fixture.componentRef.setInput('canChange', () => new Promise<boolean>((done, reject) => {
        resolve = done;
        fail = reject;
      }));
      const event = api.getEvents().find((item) => item.startStr === '2026-12-09T10:00:00Z')!;
      const oldEvent = api.getEvents().find((item) => item.startStr === event.startStr)!;
      const context = oldEvent._context;
      const relevantEvents = getRelevantEvents(
        context.getCurrentData().eventStore, oldEvent._instance!.instanceId,
      );
      const stop = api.getOption(kind === 'drop' ? 'eventDragStop' : 'eventResizeStop')!;
      // Match the native interaction plugin lifecycle: stop before FullCalendar's
      // mutation and the same EventApi snapshot as oldEvent in drop/resize.
      const interaction = {
        el: fixture.nativeElement,
        jsEvent: new MouseEvent('mouseup'),
        view: api.view,
      };
      stop({ ...interaction, event: oldEvent });
      expect(onStop).toHaveBeenCalledOnce();
      let changed!: EventChangeArg;
      const capture = (change: EventChangeArg): void => {
        changed = change;
      };
      api.on('eventChange', capture);
      if (kind === 'drop') event.moveDates({ days: 1 });
      else event.moveEnd({ minutes: 30 });
      api.off('eventChange', capture);
      expect(changed.relatedEvents.some((item) => item.id === 'secondary')).toBe(true);
      // Pointer interactions merge only the old relevant data; unlike moveDates(),
      // they don't restore the whole prior store. This exposes stale instance duplicates.
      const revert = vi.fn(() => {
        context.dispatch({ type: 'MERGE_EVENTS', eventStore: relevantEvents });
      });
      const change = { ...interaction, ...changed, oldEvent, revert };
      const zero = { years: 0, months: 0, days: 0, milliseconds: 0 };
      if (kind === 'drop') api.getOption('eventDrop')!({ ...change, delta: { ...zero, days: 1 } });
      else
        api.getOption('eventResize')!({
          ...change,
          startDelta: zero,
          endDelta: { ...zero, milliseconds: 30 * 60 * 1000 },
        });
      if (refetched) source.mockResolvedValue([first, { ...secondRecurring, startTime: '12:00' }]);
      else if (refreshedPrimary === 'removed') source.mockResolvedValue([]);
      else if (refreshedPrimary) source.mockResolvedValue([{ ...first, startTime: '08:00' }]);
      unrelated.mockResolvedValue([{ id: 'outside', title: 'Unrelated refreshed', start: '2026-12-11' }]);
      if (refreshedPrimary === 'same-range') {
        api.getEventSourceById('group')!.refetch();
        api.getEventSourceById('unrelated')!.refetch();
      } else fixture.componentInstance.next();
      if (refreshedPrimary === 'disabled') fixture.componentRef.setInput('disabled', true);
      const secondaryStart = refetched ? '12:00' : '13:00';
      const restored = `2026-12-09T${secondaryStart}:00Z`;
      const expectedPrimary = !refreshedPrimary ? '2026-12-09T10:00:00Z' :
        refreshedPrimary === 'removed' ? null : '2026-12-09T08:00:00Z';
      const primaryStarts = () => api.getEvents().filter((item) => item.id === 'primary')
        .map((item) => item.startStr);
      await vi.waitFor(() => {
        if (expectedPrimary) expect(primaryStarts()).toContain(expectedPrimary);
        else expect(primaryStarts()).toHaveLength(0);
        if (sourceKind === 'mixed-fixed') {
          expect(starts()).toContain('2026-12-10T13:00:00Z');
          expect(starts()).not.toContain(restored);
        } else expect(starts()).toContain(restored);
        if (sourceKind !== 'input')
          expect(api.getEventById('outside')?.title).toBe('Unrelated refreshed');
      });
      if (refreshedPrimary === 'error') fail(error);
      else resolve(approved);
      await fixture.whenStable();
      const stale = refetched || !!refreshedPrimary;
      expect(accepted).toHaveBeenCalledTimes(approved && !stale ? 1 : 0);
      expect(rejected).toHaveBeenCalledTimes(approved || stale ? 0 : 1);
      if (refreshedPrimary === 'error') expect(failed).toHaveBeenCalledExactlyOnceWith(error);
      else expect(failed).not.toHaveBeenCalled();
      expect(revert).not.toHaveBeenCalled();
      const retained = approved && refreshedPrimary === 'changed' && sourceKind === 'mixed-fixed';
      expect(starts().filter((start) => start === restored)).toHaveLength(retained ? 0 : 1);
      if (expectedPrimary) expect(primaryStarts().filter((start) => start === expectedPrimary)).toHaveLength(1);
      else expect(primaryStarts()).toHaveLength(0);
      if (sourceKind === 'mixed-fixed' && !retained)
        expect(starts()).not.toContain('2026-12-10T13:00:00Z');
      if (sourceKind !== 'input')
        expect(api.getEventById('outside')?.title).toBe('Unrelated refreshed');
    },
  );

  it('settles a resized occurrence using FullCalendar’s original event snapshot', async () => {
    const source = [{ ...weeklyOccurrence, endTime: '11:00' }];
    const { fixture, api } = await mount([], { eventSources: [source] });
    const accepted = vi.fn();
    fixture.componentInstance.eventChanged.subscribe(accepted);
    let resolve!: (approved: boolean) => void;
    fixture.componentRef.setInput(
      'canChange',
      () => new Promise<boolean>((done) => (resolve = done)),
    );
    let changed!: EventChangeArg;
    const capture = (change: EventChangeArg): void => {
      changed = change;
    };
    api.on('eventChange', capture);
    const event = api.getEvents().find((item) => item.startStr === '2026-12-09T10:00:00Z')!;
    event.moveEnd({ minutes: 30 });
    api.off('eventChange', capture);
    expect(changed.oldEvent.endStr).toBe('2026-12-09T11:00:00Z');
    expect(changed.event.endStr).toBe('2026-12-09T11:30:00Z');
    const resize = api.getOption('eventResize')!;
    resize(changed as Parameters<typeof resize>[0]);
    fixture.componentInstance.next();
    await vi.waitFor(() =>
      expect(api.getEvents().map((item) => item.endStr)).toContain('2026-12-09T11:00:00Z'),
    );
    resolve(true);
    await fixture.whenStable();
    expect(accepted).toHaveBeenCalledWith(expect.objectContaining({ kind: 'resize' }));
  });

  it.each(['11:00', null])('keeps an authoritative recurring refetch across overlapping ranges (%s)', async (startTime) => {
    const recurring = { id: 'primary', title: 'Weekly', daysOfWeek: [3], startTime: '10:00' };
    const source = vi.fn(async () => [recurring]);
    const { fixture, api, accepted, rejected, revert, resolve } = await pendingDrop([], {
      moveLastOccurrence: true,
      options: { eventSources: [source] },
    });
    const before = api.view.activeEnd.getTime();
    source.mockResolvedValue(startTime ? [{ ...recurring, startTime }] : []);
    fixture.componentInstance.next();
    expect(api.view.activeStart.getTime()).toBeLessThan(before);
    await vi.waitFor(() => {
      const times = api.getEvents().filter((item) => item.id === 'primary').map((item) => item.startStr);
      if (startTime) expect(times).toContain('2026-12-09T11:00:00Z');
      else expect(times).toHaveLength(0);
    });
    resolve(true);
    await fixture.whenStable();
    expect(accepted).not.toHaveBeenCalled();
    expect(rejected).not.toHaveBeenCalled();
    expect(revert).not.toHaveBeenCalled();
  });

  it.each([
    [{ id: 'primary', title: 'Main', date: '2026-11-18' }, { date: '2026-11-21' }, '2026-11-21'],
    [
      { id: 'primary', title: 'Weekly', daysOfWeek: [3], startTime: '10:00' },
      { daysOfWeek: [4], startTime: '11:00' },
      '2026-11-19T11:00:00Z',
    ],
  ] as const)('keeps authoritative updates to time fields on an affected input (%j)', async (event, update, expected) => {
    const { fixture, api, accepted, rejected, revert, resolve } = await pendingDrop([event]);
    fixture.componentRef.setInput('events', [{ ...event, ...update }]);
    await fixture.whenStable();
    resolve(true);
    await fixture.whenStable();
    expect(api.getEvents().map((item) => item.startStr)).toContain(expected);
    expect(accepted).not.toHaveBeenCalled();
    expect(rejected).not.toHaveBeenCalled();
    expect(revert).not.toHaveBeenCalled();
  });

  it('honors approval when the host disables interactions during a save', async () => {
    const { fixture, accepted, rejected, revert, resolve } = await pendingDrop([primary]);
    fixture.componentRef.setInput('disabled', true);
    await fixture.whenStable();
    resolve(true);
    await fixture.whenStable();
    expect(accepted).toHaveBeenCalledOnce();
    expect(rejected).not.toHaveBeenCalled();
    expect(revert).not.toHaveBeenCalled();
  });

  it('reverts a proposal made while already disabled without asking the app', async () => {
    const { fixture, api } = await mount([primary]);
    const canChange = vi.fn(() => true);
    const rejected = vi.fn();
    const revert = vi.fn();
    fixture.componentInstance.changeRejected.subscribe(rejected);
    fixture.componentRef.setInput('canChange', canChange);
    fixture.componentRef.setInput('disabled', true);
    const event = api.getEventById('primary')!;
    api.getOption('eventDrop')!({
      event,
      oldEvent: event,
      relatedEvents: [],
      revert,
    } as unknown as Parameters<NonNullable<CalendarOptions['eventDrop']>>[0]);
    await fixture.whenStable();
    expect(canChange).not.toHaveBeenCalled();
    expect(rejected).toHaveBeenCalledOnce();
    expect(revert).toHaveBeenCalledOnce();
  });
});

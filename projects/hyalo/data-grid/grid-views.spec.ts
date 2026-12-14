import { type HyGridState } from './grid-model';
import {
  createHyGridView,
  decodeHyGridView,
  encodeHyGridView,
  normalizeHyGridViewName,
  shareHyGridView,
  type HyGridView,
} from './grid-views';

describe('grid views', () => {
  const columns = ['name', 'team', 'amount'];
  const sizes = [10, 25, 50];
  const state: HyGridState = {
    version: 1,
    query: {
      page: 3,
      pageSize: 10,
      first: 20,
      sorts: [{ column: 'amount', direction: 'desc' }],
      filters: [{ column: 'name', operator: 'contains', value: 'Ada' }],
      search: 'ada@example.com',
      groupBy: ['team'],
    },
    widths: { name: 240 },
    order: ['amount', 'name'],
    hidden: ['team'],
    selected: [7, 'b-12'],
    expandedGroups: ['["team","[\\"string\\",\\"Sales\\"]"]'],
    expandedRows: [7],
  };
  const view = createHyGridView('  Large deals ', state);

  it('keeps the query and layout, but not the page, record IDs or expanded data', () => {
    expect(view).toEqual({
      version: 1,
      name: 'Large deals',
      state: {
        version: 1,
        query: { ...state.query, page: 1, first: 0 },
        widths: { name: 240 },
        order: ['amount', 'name'],
        hidden: ['team'],
        selected: [],
      },
    });
    expect(() => createHyGridView('  ', state)).toThrow();
    expect(() => createHyGridView('\u200b\u200c\ufeff ', state)).toThrow();
    expect(createHyGridView(' \u200fبزرگ\u200cها\u200c ', state).name).toBe('بزرگ\u200cها');
    expect(createHyGridView('Deals\u200b', state).name).toBe('Deals');
    const long = 'a' + ' '.repeat(100_000) + 'b';
    const started = performance.now();
    expect(normalizeHyGridViewName(long)).toBe(long);
    expect(performance.now() - started).toBeLessThan(100);
  });

  it('trims view names by code point, not by UTF-16 unit', () => {
    const tag = '\u{E0061}';
    expect(normalizeHyGridViewName(tag)).toBe('');
    expect(() => createHyGridView(tag + ' ' + tag, state)).toThrow();
    expect(normalizeHyGridViewName(tag + 'Deals' + tag)).toBe('Deals');
    // A smiley, and a technologist joined by a zero-width joiner.
    const emoji = '\u{1F600}Deals \u{1F469}\u200d\u{1F4BB}';
    expect(normalizeHyGridViewName(' ' + emoji + '\u200b')).toBe(emoji);
    const scotland = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}';
    expect(normalizeHyGridViewName('Deals ' + scotland + ' ')).toBe('Deals ' + scotland);
    expect(normalizeHyGridViewName('Deals\u{E0067}\u{E007F}')).toBe('Deals');
    expect(normalizeHyGridViewName('Deals1\u{E0067}\u{E007F}')).toBe('Deals1');
    expect(normalizeHyGridViewName('بزرگ\u200cها')).toBe('بزرگ\u200cها');
    // Other characters that render as nothing make a blank name; a visible format mark stays.
    expect(normalizeHyGridViewName('\uFE0F')).toBe('');
    expect(normalizeHyGridViewName('\u{E0100}')).toBe('');
    expect(normalizeHyGridViewName('\u3164')).toBe('');
    expect(normalizeHyGridViewName('\u06DD1')).toBe('\u06DD1');
  });

  it('keeps emoji and text presentation in saved view names', () => {
    const names = ['فروش \u2764\uFE0F', 'Flights \u2708\uFE0F', 'Flights \u2708\uFE0E'];
    const savedNames = names.map((name) => {
      const saved = createHyGridView('\u200F ' + name + '\u200B ', state);
      return decodeHyGridView(encodeHyGridView(saved), columns, sizes).name;
    });
    expect(savedNames).toEqual(names);
    expect(normalizeHyGridViewName('Deals\uFE0F')).toBe('Deals');
    expect(normalizeHyGridViewName('Deals \u2708\uFE0F\uFE0E')).toBe('Deals \u2708\uFE0F');
    expect(normalizeHyGridViewName('\uFE0E \u{E0061}\uFE0F')).toBe('');
  });

  it('round trips a view through app storage', () => {
    expect(decodeHyGridView(encodeHyGridView(view), columns, sizes)).toEqual(view);
  });

  it('drops columns that no longer exist and keeps the rest of the view', () => {
    const old = createHyGridView('Old', {
      ...state,
      query: {
        ...state.query,
        sorts: [
          { column: 'region', direction: 'asc' },
          { column: 'amount', direction: 'desc' },
        ],
        filters: [
          { column: 'region', operator: 'eq', value: 'EU' },
          { column: 'name', operator: 'contains', value: 'Ada' },
        ],
        groupBy: ['region', 'team'],
      },
      widths: { name: 240, region: 120 },
      order: ['region', 'amount', 'name'],
      hidden: ['region', 'team'],
    });
    expect(decodeHyGridView(encodeHyGridView(old), columns, sizes).state).toEqual(
      createHyGridView('Old', state).state,
    );
  });

  it('rejects a view that would hide every column once missing columns are dropped', () => {
    const old = createHyGridView('Old', { ...state, hidden: ['name', 'team', 'amount'] });
    expect(() =>
      decodeHyGridView(encodeHyGridView(old), [...columns, 'region'], sizes),
    ).not.toThrow();
    expect(() => decodeHyGridView(encodeHyGridView(old), columns, sizes)).toThrow();
  });

  it('keeps only the known query, sort and filter keys', () => {
    const stored = JSON.stringify({
      ...view,
      state: {
        ...view.state,
        query: {
          ...view.state.query,
          token: 'secret-123',
          sorts: [{ column: 'amount', direction: 'desc', note: 'secret-123' }],
          filters: [{ column: 'name', operator: 'contains', value: 'Ada', email: 'secret-123' }],
        },
      },
    });
    const decoded = decodeHyGridView(stored, columns, sizes);
    expect(Object.keys(decoded.state.query).sort()).toEqual([
      'filters',
      'first',
      'groupBy',
      'page',
      'pageSize',
      'search',
      'sorts',
    ]);
    expect(decoded.state.query.filters).toEqual(state.query.filters);
    expect(encodeHyGridView(decoded)).not.toContain('secret-123');
  });

  it('rejects a page size the app does not offer', () => {
    const huge = {
      ...view,
      state: { ...view.state, query: { ...view.state.query, pageSize: 1e9 } },
    };
    expect(() => decodeHyGridView(JSON.stringify(huge), columns, sizes)).toThrow();
    expect(() => decodeHyGridView(encodeHyGridView(view), columns, [25, 50])).toThrow();
    expect(decodeHyGridView(encodeHyGridView(view), columns, [10])).toEqual(view);
  });

  it.each<[string, unknown]>([
    ['an unknown view version', { ...view, version: 2 }],
    ['an unknown state version', { ...view, state: { ...view.state, version: 2 } }],
    ['a blank name', { ...view, name: ' ' }],
    ['a missing state', { version: 1, name: 'View' }],
    ['an array of widths', { ...view, state: { ...view.state, widths: [240] } }],
    ['a column ID that is not a string', { ...view, state: { ...view.state, order: [1] } }],
    [
      'an invalid filter on a known column',
      {
        ...view,
        state: {
          ...view.state,
          query: {
            ...view.state.query,
            filters: [{ column: 'amount', operator: 'between', value: [5, 1] }],
          },
        },
      },
    ],
  ])('rejects %s', (_case, value) => {
    expect(() => decodeHyGridView(JSON.stringify(value), columns, sizes)).toThrow();
  });

  it('replaces the typed view name in shared views', () => {
    const named = createHyGridView('Deals of ada@example.com', state);
    const shared = shareHyGridView(named, { name: 'Shared view' });
    expect(shared.name).toBe('Shared view');
    expect(encodeHyGridView(shared)).not.toContain('ada@example.com');
    expect(shareHyGridView(named, { name: 'نمای مشترک' }).name).toBe('نمای مشترک');
    expect(shareHyGridView(named, { name: named.name }).name).toBe(named.name);
  });

  it('leaves filter and search values out of shared views unless asked', () => {
    const leaky: HyGridView = { ...view, state: { ...view.state, selected: [7] } };
    const shared = shareHyGridView(leaky, { name: 'Shared view' });
    expect(shared.state.query.filters).toEqual([]);
    expect(shared.state.query.search).toBe('');
    expect(shared.state.query.sorts).toEqual(state.query.sorts);
    expect(shared.state.selected).toEqual([]);
    expect(encodeHyGridView(shared)).not.toMatch(/Ada|example\.com|b-12/);

    const withValues = shareHyGridView(leaky, { name: 'Shared view', filterValues: true });
    expect(withValues.state.query.filters).toEqual(state.query.filters);
    expect(withValues.state.query.search).toBe(state.query.search);
    expect(withValues.state.selected).toEqual([]);
  });
});

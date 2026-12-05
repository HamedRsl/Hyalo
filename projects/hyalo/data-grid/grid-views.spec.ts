import { type HyGridState } from './grid-model';
import {
  createHyGridView,
  decodeHyGridView,
  encodeHyGridView,
  shareHyGridView,
  type HyGridView,
} from './grid-views';

describe('grid views', () => {
  const columns = ['name', 'team', 'amount'];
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
  });

  it('round trips a view through app storage', () => {
    expect(decodeHyGridView(encodeHyGridView(view), columns)).toEqual(view);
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
    expect(decodeHyGridView(encodeHyGridView(old), columns).state).toEqual(
      createHyGridView('Old', state).state,
    );
  });

  it('rejects a view that would hide every column once missing columns are dropped', () => {
    const old = createHyGridView('Old', { ...state, hidden: ['name', 'team', 'amount'] });
    expect(() => decodeHyGridView(encodeHyGridView(old), [...columns, 'region'])).not.toThrow();
    expect(() => decodeHyGridView(encodeHyGridView(old), columns)).toThrow();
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
    const decoded = decodeHyGridView(stored, columns);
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
    expect(() => decodeHyGridView(JSON.stringify(value), columns)).toThrow();
  });

  it('leaves filter and search values out of shared views unless asked', () => {
    const leaky: HyGridView = { ...view, state: { ...view.state, selected: [7] } };
    const shared = shareHyGridView(leaky);
    expect(shared.state.query.filters).toEqual([]);
    expect(shared.state.query.search).toBe('');
    expect(shared.state.query.sorts).toEqual(state.query.sorts);
    expect(shared.state.selected).toEqual([]);
    expect(encodeHyGridView(shared)).not.toMatch(/Ada|example\.com|b-12/);

    const withValues = shareHyGridView(leaky, { filterValues: true });
    expect(withValues.state.query.filters).toEqual(state.query.filters);
    expect(withValues.state.query.search).toBe(state.query.search);
    expect(withValues.state.selected).toEqual([]);
  });
});

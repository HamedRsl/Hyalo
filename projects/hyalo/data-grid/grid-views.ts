import { decodeHyGridState, type HyGridFilter, type HyGridState } from './grid-model';

/** A named grid view: the query and column layout from `getState()`. Apply it with `restoreState(encodeHyGridState(view.state))`. */
export interface HyGridView {
  readonly version: 1;
  readonly name: string;
  readonly state: HyGridState;
}

export interface HyGridShareOptions {
  /** Name of the shared view. Users type view names, so they can hold personal data: pass a neutral name in the app's language, or `view.name` to keep it. */
  readonly name: string;
  /** Keep filter and search values. They can hold personal data, so they are left out by default. */
  readonly filterValues?: boolean;
}

/**
 * Builds a view from `getState()`. The view starts on the first page and leaves out the
 * selection and expanded rows and groups, because those hold record IDs and data values.
 * Create the default view the same way before restoring a saved one; restoring it is the reset path.
 */
export function createHyGridView(name: string, state: HyGridState): HyGridView {
  const label = normalizeHyGridViewName(name);
  if (!label) throw new Error('A grid view needs a name');
  return {
    version: 1,
    name: label,
    state: {
      version: 1,
      // Copied key by key, so nothing extra from storage or a URL is kept.
      query: {
        page: 1,
        pageSize: state.query.pageSize,
        first: 0,
        sorts: state.query.sorts.map(({ column, direction }) => ({ column, direction })),
        filters: state.query.filters.map(
          ({ column, operator, value }) => ({ column, operator, value }) as HyGridFilter,
        ),
        search: state.query.search,
        groupBy: state.query.groupBy,
      },
      widths: state.widths,
      order: state.order,
      hidden: state.hidden,
      selected: [],
    },
  };
}

/**
 * Trims spaces and default-ignorable Unicode characters from both ends. Keeps characters
 * inside the name, emoji presentation selectors on an emoji base, and trailing flag tags.
 * An empty result is not a valid name.
 */
export function normalizeHyGridViewName(name: string): string {
  // By code point, so a format character outside the BMP is trimmed whole and no emoji is split.
  // A loop rather than an end-anchored regex, which slows down on long runs of spaces.
  const chars = Array.from(name),
    invisible = /^[\s\p{Default_Ignorable_Code_Point}]$/u;
  let start = 0,
    end = chars.length;
  while (start < end && invisible.test(chars[start] ?? '')) start++;
  while (end > start && invisible.test(chars[end - 1] ?? '')) {
    if (endsWithEmojiPresentation(chars, start, end) || endsWithEmojiTags(chars, end)) break;
    end--;
  }
  return chars.slice(start, end).join('');
}

/** A bare presentation selector is padding; keep it only directly after an emoji base. */
function endsWithEmojiPresentation(chars: readonly string[], start: number, end: number): boolean {
  const selector = chars[end - 1];
  return (
    end - start >= 2 &&
    (selector === '\uFE0E' || selector === '\uFE0F') &&
    /^\p{Emoji}$/u.test(chars[end - 2] ?? '')
  );
}

/** Whether `chars` ends at `end` with the tags and cancel tag of a flag such as Scotland's. */
function endsWithEmojiTags(chars: readonly string[], end: number): boolean {
  if (chars[end - 1] !== '\u{E007F}') return false;
  let base = end - 1;
  while (base > 0 && /^[\u{E0020}-\u{E007E}]$/u.test(chars[base - 1] ?? '')) base--;
  // Unicode defines tag sequences only on the black flag, so a digit or other emoji keeps no tags.
  return base < end - 1 && chars[base - 1] === '\u{1F3F4}';
}

export function encodeHyGridView(view: HyGridView): string {
  return JSON.stringify(view);
}

/**
 * Reads a saved view for the current columns. Columns that no longer exist are dropped from
 * the sorts, filters, grouping and layout, so an older view still opens. Any other mismatch,
 * including an unknown version or a view that hides every column, throws so the app can fall
 * back to its default view. So does a page size outside `pageSizes`, which keeps a shared link
 * from asking for a huge page: pass the sizes the grid offers, including its starting page size.
 */
export function decodeHyGridView(
  text: string,
  columns: readonly string[],
  pageSizes: readonly number[],
): HyGridView {
  const view: unknown = JSON.parse(text);
  if (
    !isRecord(view) ||
    view['version'] !== 1 ||
    typeof view['name'] !== 'string' ||
    !isRecord(view['state'])
  )
    throw new Error('Invalid grid view');
  const known = new Set(columns),
    state = view['state'],
    query = state['query'];
  // Only string IDs of missing columns are removed. Malformed entries stay, so
  // decodeHyGridState still rejects them.
  const stale = (id: unknown): boolean => typeof id === 'string' && !known.has(id);
  const ids = (value: unknown): unknown =>
    Array.isArray(value) ? value.filter((id) => !stale(id)) : value;
  const byColumn = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.filter((item) => !(isRecord(item) && stale(item['column'])))
      : value;
  const widths = state['widths'];
  const current = {
    ...state,
    query: isRecord(query)
      ? {
          ...query,
          sorts: byColumn(query['sorts']),
          filters: byColumn(query['filters']),
          groupBy: ids(query['groupBy']),
        }
      : query,
    widths: isRecord(widths)
      ? Object.fromEntries(Object.entries(widths).filter(([id]) => !stale(id)))
      : widths,
    order: ids(state['order']),
    hidden: ids(state['hidden']),
  };
  const decoded = decodeHyGridState(JSON.stringify(current), columns);
  if (columns.every((id) => decoded.hidden.includes(id)))
    throw new Error('A grid view must show at least one column');
  if (!pageSizes.includes(decoded.query.pageSize)) throw new Error('Unsupported grid page size');
  return createHyGridView(view['name'], decoded);
}

/**
 * Prepares a view for a shared URL. Record IDs are never included. Filter and search values are
 * removed unless `filterValues` is set, and the typed name is replaced with `name`.
 * Storage, access and tenant scoping stay with the app.
 */
export function shareHyGridView(view: HyGridView, options: HyGridShareOptions): HyGridView {
  const shared = createHyGridView(options.name, view.state);
  return options.filterValues
    ? shared
    : {
        ...shared,
        state: { ...shared.state, query: { ...shared.state.query, filters: [], search: '' } },
      };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

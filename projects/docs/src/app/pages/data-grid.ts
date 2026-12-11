import { EXAMPLE } from './examples/data-grid';
import {ChangeDetectionStrategy,Component,DOCUMENT,DestroyRef,afterNextRender,computed,effect,inject,signal,untracked,viewChild} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {HyDataGrid, compareHyGridValues, createHyGridView, decodeHyGridView, encodeHyGridState, encodeHyGridView, filterHyGridValue, normalizeHyGridViewName, shareHyGridView, type HyGridColumn, type HyGridQuery, type HyGridView} from '@hyalo/angular/data-grid';
import {HyLocale, normalizeSearch, pickLocaleMessages} from '@hyalo/angular/core';

import {ActivatedRoute, Router} from '@angular/router';
import {HyButton} from '@hyalo/angular/button';
import {DocsPage} from '../shared/page';
import {DocsExample} from '../shared/example';
import {DocsImport} from '../shared/import';
import {DocsApiTable} from '../shared/api-table';
import {PHASE6_API} from './phase6-api';

interface Project {
  readonly id: number;
  readonly name: string;
  readonly team: string;
  readonly capacity: number;
}

const PROJECTS: readonly Project[] = Array.from({ length: 500 }, (_, index) => ({
  id: index + 1,
  name: ['Aster', 'Cedar', 'Juniper', 'Maple'][index % 4] + ' ' + (index + 1),
  team: ['Design', 'Engineering', 'Support'][index % 3] ?? 'Design',
  capacity: 20 + (index % 75),
}));

const VIEWS_KEY = 'hyalo-docs-data-grid-views';

// The link holds base64url of the UTF-8 JSON. It has no % escapes, so a link cut short still opens
// this page, fails to decode and falls back to Default, instead of failing the router's URL parsing.
function encodeViewParam(view: HyGridView): string {
  const bytes = new TextEncoder().encode(encodeHyGridView(view));
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function decodeViewParam(text: string): string {
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

// Stands in for an HTTP API. Answers take 150 to 900 ms, so an older request can
// finish after a newer one.
function fetchProjects(
  query: HyGridQuery,
  signal: AbortSignal,
): Promise<{ readonly rows: readonly Project[]; readonly total: number }> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      const value = (row: Project, column: string): string | number =>
        row[column as keyof Project];
      const search = normalizeSearch(query.search, 'en');
      const collator = new Intl.Collator('en', { numeric: true });
      const rows = PROJECTS.filter(
        (row) =>
          query.filters.every((filter) =>
            filterHyGridValue(value(row, filter.column), filter, 'en'),
          ) &&
          normalizeSearch(row.name + ' ' + row.team, 'en').includes(search),
      ).sort((a, b) => {
        for (const sort of query.sorts) {
          const order = compareHyGridValues(value(a, sort.column), value(b, sort.column), collator);
          if (order) return sort.direction === 'asc' ? order : -order;
        }
        return 0;
      });
      resolve({ rows: rows.slice(query.first, query.first + query.pageSize), total: rows.length });
    }, 150 + Math.random() * 750);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    }, { once: true });
  });
}

@Component({selector:'docs-data-grid-page',imports:[HyDataGrid,HyButton,DocsPage,DocsExample,DocsImport,DocsApiTable],changeDetection:ChangeDetectionStrategy.OnPush,templateUrl:'./data-grid.html',styleUrl:'./phase6.css'})
export default class DataGridPage{
  protected readonly example = EXAMPLE;

protected readonly rows=PHASE6_API['data-grid']??[];

protected readonly records=signal<readonly Project[]>(PROJECTS.slice(0,120));
protected readonly key=(row:{id:number}):number=>row.id;
protected readonly name=(row:{name:string}):string=>row.name;
protected readonly columns:readonly HyGridColumn<Project>[]=[
{id:'name',header:'Project',cell:row=>row.name,sortable:true,pinned:'start',width:220,write:(row,value)=>({...row,name:String(value??'')}),validate:value=>String(value??'').trim()?null:'Enter a project name'},
{id:'team',header:'Team',cell:row=>row.team,sortable:true,width:170},
{id:'capacity',header:'Capacity',cell:row=>row.capacity,sortable:true,editor:'number',aggregate:'avg',write:(row,value)=>({...row,capacity:Number(value)}),width:160}
];
protected readonly groups=signal<readonly string[]>([]);
protected readonly virtual=signal(false);

  private readonly document = inject(DOCUMENT);
  private readonly viewsGrid = viewChild<HyDataGrid<Project>>('viewsGrid');
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly defaultView = signal<HyGridView | null>(null);
  private request: AbortController | null = null;
  protected readonly remoteProjects = signal<readonly Project[]>([]);
  protected readonly remoteTotal = signal(0);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly cancelled = signal(0);
  protected readonly views = signal<readonly HyGridView[]>([]);
  protected readonly current = signal('');
  // The view opened from a link. The selector keeps listing it as Shared view for the life of the
  // page, so it can be picked again after the user leaves it.
  protected readonly sharedView = signal<HyGridView | null>(null);
  // True while the grid state came from the shared view rather than Default or a saved view.
  private readonly onShared = signal(false);
  // Set while the page's own removal of ?view= is on its way, so openLink does not treat it as the
  // user leaving the link from outside.
  private droppedLink = false;
  private readonly queryParams = toSignal(this.route.queryParamMap, { requireSync: true });
  private readonly viewParam = computed(() => this.queryParams().get('view'));
  // The entry the grid state came from: a saved view, the shared view or Default.
  private readonly baseView = computed(() => {
    const name = this.current();
    if (name) return this.views().find((view) => view.name === name) ?? null;
    return (this.onShared() && this.sharedView()) || this.defaultView();
  });
  // After a sort, filter or layout change the selector shows Edited view, so picking the entry the
  // grid came from is a real `change` and applies that view again.
  protected readonly edited = computed(() => {
    const grid = this.viewsGrid(),
      base = this.baseView();
    return (
      !!grid && !!base && this.viewKey(createHyGridView(base.name, grid.getState())) !== this.viewKey(base)
    );
  });
  protected readonly selection = computed(() => {
    if (this.edited()) return 'edited';
    if (this.current()) return 'saved:' + this.current();
    return this.onShared() ? 'shared' : 'default';
  });
  private readonly locale = inject(HyLocale).locale;
  protected readonly viewText = computed(() =>
    pickLocaleMessages(
      {
        en: {
          defaultView: 'Default',
          sharedView: 'Shared view',
          editedView: 'Edited view',
          brokenLink: 'This shared link could not be opened',
        },
        fa: {
          defaultView: 'پیش‌فرض',
          sharedView: 'نمای اشتراکی',
          editedView: 'نمای ویرایش‌شده',
          brokenLink: 'این پیوند اشتراکی باز نشد',
        },
      },
      this.locale(),
    ),
  );
  protected readonly viewName = signal('');
  protected readonly status = signal('');
  protected readonly draftName = computed(() => normalizeHyGridViewName(this.viewName()));
  protected readonly canRename = computed(() => {
    const name = this.draftName();
    return !!this.current() && !!name && !this.views().some((view) => view.name === name);
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.abort());
    afterNextRender(() => {
      const grid = this.viewsGrid();
      if (!grid) return;
      // The grid's own starting state is the default view; restoring it is the reset path.
      const defaultView = createHyGridView('Default', grid.getState());
      this.defaultView.set(defaultView);
      this.views.set(this.readViews(grid.options().pageSizes));
    });
    // Follows ?view= after the first render, also when a navigation the page did not start, such
    // as a sidebar link or Back, adds or removes it while the page stays open.
    effect(() => {
      const text = this.viewParam(),
        grid = this.viewsGrid(),
        defaultView = this.defaultView();
      if (grid && defaultView) untracked(() => this.openLink(grid, text, defaultView));
    });
  }

  // Only the latest query may fill the grid: a newer one aborts the request before it.
  protected async load(query: HyGridQuery): Promise<void> {
    if (this.request) {
      this.request.abort();
      this.cancelled.update((count) => count + 1);
    }
    const request = new AbortController();
    this.request = request;
    this.loading.set(true);
    this.loadError.set('');
    try {
      const page = await fetchProjects(query, request.signal);
      if (request.signal.aborted) return;
      this.remoteProjects.set(page.rows);
      this.remoteTotal.set(page.total);
    } catch {
      if (request.signal.aborted) return;
      this.loadError.set('Could not load projects');
    }
    this.request = null;
    this.loading.set(false);
  }

  // Values: default, shared, or saved: and a view name. Edited view is only listed while selected.
  protected pickView(grid: HyDataGrid<Project>, value: string): void {
    const shared = this.sharedView();
    if (value !== 'shared') this.applyView(grid, value.startsWith('saved:') ? value.slice(6) : '');
    else if (shared) {
      grid.restoreState(encodeHyGridState(shared.state));
      this.onShared.set(true);
      this.current.set('');
      this.viewName.set('');
      this.status.set('');
    }
  }

  protected applyView(grid: HyDataGrid<Project>, name: string): void {
    const view = name ? this.views().find((item) => item.name === name) : this.defaultView();
    if (!view) return;
    grid.restoreState(encodeHyGridState(view.state));
    this.forgetLink();
    this.current.set(name);
    this.viewName.set(name);
    this.status.set('');
  }

  protected resetView(grid: HyDataGrid<Project>): void {
    this.applyView(grid, '');
    this.status.set('Back to the default view');
  }

  protected saveView(grid: HyDataGrid<Project>): void {
    const view = createHyGridView(this.draftName(), grid.getState());
    this.status.set('Saved ' + view.name);
    this.storeViews([...this.views().filter((item) => item.name !== view.name), view]);
    this.forgetLink();
    this.current.set(view.name);
  }

  protected renameView(): void {
    const name = this.draftName();
    const views = this.views().map((view) =>
      view.name === this.current() ? createHyGridView(name, view.state) : view,
    );
    this.status.set('Renamed to ' + name);
    this.storeViews(views);
    this.current.set(name);
  }

  protected deleteView(grid: HyDataGrid<Project>): void {
    const name = this.current();
    this.applyView(grid, '');
    this.status.set('Deleted ' + name);
    this.storeViews(this.views().filter((view) => view.name !== name));
  }

  // Filter values, search text and view names can be personal data, so the link leaves them out.
  protected async copyLink(grid: HyDataGrid<Project>): Promise<void> {
    const name = this.viewText().sharedView;
    const view = shareHyGridView(createHyGridView(name, grid.getState()), { name });
    const url = new URL(this.document.location.href);
    url.searchParams.set('view', encodeViewParam(view));
    try {
      await this.document.defaultView?.navigator.clipboard.writeText(url.href);
      this.status.set('Copied a link with the sort and layout, without filters or search');
    } catch {
      this.status.set('Could not copy the link');
    }
  }

  private openLink(grid: HyDataGrid<Project>, text: string | null, defaultView: HyGridView): void {
    if (text === null) {
      // The page's own removal must not reset a view the user picked while it was on its way.
      if (!this.droppedLink && this.onShared()) this.applyView(grid, '');
      this.droppedLink = false;
      return;
    }
    const view = this.parseLink(text, grid.options().pageSizes);
    if (!view) {
      this.status.set(this.viewText().brokenLink);
      this.forgetLink();
      return;
    }
    grid.restoreState(encodeHyGridState(view.state));
    // A link that matches Default or a saved view selects that entry, so Rename and Delete work on it.
    const key = this.viewKey(view);
    const saved = this.views().find((item) => this.viewKey(item) === key);
    const isDefault = this.viewKey(defaultView) === key;
    this.current.set(isDefault ? '' : (saved?.name ?? ''));
    this.viewName.set(this.current());
    this.onShared.set(!isDefault && !saved);
    if (this.onShared()) this.sharedView.set(view);
    // A matching entry stands on its own, so the address no longer needs the link.
    else this.forgetLink();
    this.status.set('Opened a shared view');
  }

  // Compares the effective query and layout: filters (one per column) have no order, only shown
  // columns have an order, unlisted ones keep their definition order, and widths fall back to the
  // column defaults.
  private viewKey(view: HyGridView): string {
    const { query, widths, order, hidden } = view.state;
    const ids = this.columns.map((column) => column.id);
    const shown = ids.filter((id) => !hidden.includes(id));
    const filters = [...query.filters].sort((a, b) => ids.indexOf(a.column) - ids.indexOf(b.column));
    return JSON.stringify([
      { ...query, filters },
      [...order.filter((id) => shown.includes(id)), ...shown.filter((id) => !order.includes(id))],
      this.columns.map((column) => widths[column.id] ?? column.width ?? null),
      ids.filter((id) => hidden.includes(id)),
    ]);
  }

  // Leaving the link's view drops ?view= from the address, so a reload or bookmark does not reopen
  // the link. The Shared view entry stays listed. Scrolling stays where it is.
  private forgetLink(): void {
    this.onShared.set(false);
    if (!this.route.snapshot.queryParamMap.has('view')) return;
    this.droppedLink = true;
    void this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { view: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
      scroll: 'manual',
    });
  }

  private parseLink(text: string, pageSizes: readonly number[]): HyGridView | null {
    try {
      return this.parseView(decodeViewParam(text), pageSizes);
    } catch {
      return null;
    }
  }

  private parseView(text: string, pageSizes: readonly number[]): HyGridView | null {
    try {
      const columns = this.columns.map((column) => column.id);
      return decodeHyGridView(text, columns, pageSizes);
    } catch {
      return null;
    }
  }

  private readViews(pageSizes: readonly number[]): readonly HyGridView[] {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(VIEWS_KEY) ?? '[]');
      return Array.isArray(saved)
        ? saved.map((text) => this.parseView(String(text), pageSizes)).filter((view) => view !== null)
        : [];
    } catch {
      return [];
    }
  }

  // Views stay with the app: this demo keeps them in the browser, a real app might use its API.
  private storeViews(views: readonly HyGridView[]): void {
    this.views.set(views);
    try {
      localStorage.setItem(VIEWS_KEY, JSON.stringify(views.map(encodeHyGridView)));
    } catch {
      this.status.set('Views will last until the page closes');
    }
  }
}

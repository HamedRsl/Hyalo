import { EXAMPLE } from './examples/data-grid';
import {ChangeDetectionStrategy,Component,DOCUMENT,DestroyRef,afterNextRender,computed,inject,signal,viewChild} from '@angular/core';
import {HyDataGrid, compareHyGridValues, createHyGridView, decodeHyGridView, encodeHyGridState, encodeHyGridView, filterHyGridValue, shareHyGridView, type HyGridColumn, type HyGridQuery, type HyGridView} from '@hyalo/angular/data-grid';
import {normalizeSearch} from '@hyalo/angular/core';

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
  private readonly viewsGrid = viewChild.required<HyDataGrid<Project>>('viewsGrid');
  private defaultView: HyGridView | null = null;
  private request: AbortController | null = null;
  protected readonly remoteProjects = signal<readonly Project[]>([]);
  protected readonly remoteTotal = signal(0);
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly cancelled = signal(0);
  protected readonly views = signal<readonly HyGridView[]>([]);
  protected readonly current = signal('');
  protected readonly viewName = signal('');
  protected readonly status = signal('');
  protected readonly canRename = computed(() => {
    const name = this.viewName().trim();
    return !!this.current() && !!name && !this.views().some((view) => view.name === name);
  });

  constructor() {
    inject(DestroyRef).onDestroy(() => this.request?.abort());
    afterNextRender(() => {
      // The grid's own starting state is the default view; restoring it is the reset path.
      this.defaultView = createHyGridView('Default', this.viewsGrid().getState());
      this.views.set(this.readViews());
      const shared = new URLSearchParams(this.document.location.search).get('view');
      const view = shared === null ? null : this.parseView(shared);
      if (view) {
        this.viewsGrid().restoreState(encodeHyGridState(view.state));
        this.status.set('Opened the shared view ' + view.name);
      }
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

  protected applyView(name: string): void {
    const view = name ? this.views().find((item) => item.name === name) : this.defaultView;
    if (!view) return;
    this.viewsGrid().restoreState(encodeHyGridState(view.state));
    this.current.set(name);
    this.viewName.set(name);
    this.status.set('');
  }

  protected resetView(): void {
    this.applyView('');
    this.status.set('Back to the default view');
  }

  protected saveView(): void {
    const view = createHyGridView(this.viewName(), this.viewsGrid().getState());
    this.status.set('Saved ' + view.name);
    this.storeViews([...this.views().filter((item) => item.name !== view.name), view]);
    this.current.set(view.name);
  }

  protected renameView(): void {
    const name = this.viewName().trim();
    this.status.set('Renamed to ' + name);
    this.storeViews(
      this.views().map((view) =>
        view.name === this.current() ? createHyGridView(name, view.state) : view,
      ),
    );
    this.current.set(name);
  }

  protected deleteView(): void {
    const name = this.current();
    this.applyView('');
    this.status.set('Deleted ' + name);
    this.storeViews(this.views().filter((view) => view.name !== name));
  }

  // Filter and search values can be personal data, so the shared link leaves them out.
  protected async copyLink(): Promise<void> {
    const state = this.viewsGrid().getState();
    const view = shareHyGridView(createHyGridView(this.current() || 'Shared view', state));
    const url = new URL(this.document.location.href);
    url.searchParams.set('view', encodeHyGridView(view));
    try {
      await this.document.defaultView?.navigator.clipboard.writeText(url.href);
      this.status.set('Copied a link with the sort and layout, without filters or search');
    } catch {
      this.status.set('Could not copy the link');
    }
  }

  private parseView(text: string): HyGridView | null {
    try {
      return decodeHyGridView(text, this.columns.map((column) => column.id));
    } catch {
      return null;
    }
  }

  private readViews(): readonly HyGridView[] {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(VIEWS_KEY) ?? '[]');
      return Array.isArray(saved)
        ? saved.map((text) => this.parseView(String(text))).filter((view) => view !== null)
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

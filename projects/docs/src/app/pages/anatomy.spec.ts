import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { routes } from '../app.routes';
import { COMPONENT_CATEGORIES, COMPONENT_NAV_GROUPS, NAV } from '../nav';
import { COMPONENT_TOKEN_PAGES, COMPONENT_TOKENS, type ComponentTokenGroup } from '../tokens';
import ButtonPage from './button';
import ComboboxPage from './combobox';

describe('Component reference page anatomy', () => {
  it('assigns every component in NAV to a category in COMPONENT_CATEGORIES', () => {
    const valid = new Set<string>(COMPONENT_CATEGORIES);
    const componentItems = (NAV.find((group) => group.title === 'Components')?.items ?? []).filter(
      (item) => item.path !== '/components',
    );
    const uncategorized = componentItems
      .filter((item) => !item.category || !valid.has(item.category))
      .map((item) => item.path);
    expect(uncategorized).toEqual([]);
    const groupedCount = COMPONENT_NAV_GROUPS.reduce((sum, g) => sum + g.items.length, 0);
    expect(groupedCount).toBe(componentItems.length);
  });

  it('maps every COMPONENT_TOKENS group to a defined component route', () => {
    const children = routes.find((r) => r.path === 'components')?.children ?? [];
    const componentPaths = new Set(
      children.filter((r) => r.path && !r.redirectTo).map((r) => `/components/${r.path}`),
    );
    for (const group of Object.keys(COMPONENT_TOKENS) as ComponentTokenGroup[]) {
      expect(componentPaths.has(COMPONENT_TOKEN_PAGES[group].path)).toBe(true);
    }
  });

  it('renders docs-import, docs-api-table, and docs-tokens on core primitive pages', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ButtonPage);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('docs-import')).not.toBeNull();
    expect(host.querySelector('docs-api-table')).not.toBeNull();
    expect(host.querySelector('docs-tokens')).not.toBeNull();
    fixture.destroy();
  });

  it('renders docs-import and docs-api-table on advanced form control pages', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ComboboxPage);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('docs-import')).not.toBeNull();
    expect(host.querySelector('docs-api-table')).not.toBeNull();
    fixture.destroy();
  });
});

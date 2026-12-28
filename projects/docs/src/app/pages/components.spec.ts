import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { COMPONENT_CATEGORIES, COMPONENT_NAV_GROUPS, NAV } from '../nav';
import ComponentsPage, { COMPONENT_CATALOG } from './components';

describe('Component catalog', () => {
  it('includes every component destination in alphabetical navigation order', () => {
    const destinations = (NAV.find((group) => group.title === 'Components')?.items ?? []).filter(
      (item) => item.path !== '/components',
    );
    expect(COMPONENT_CATALOG.map((item) => item.path)).toEqual(
      destinations.map((item) => item.path),
    );
    const labels = COMPONENT_CATALOG.map((item) => item.label);
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, 'en')));
    expect(COMPONENT_CATALOG.every((item) => Boolean(item.summary))).toBe(true);
  });

  it('assigns every catalog component to a shared category and mirrors grouped sidebar nav', () => {
    const validCategories = new Set<string>(COMPONENT_CATEGORIES);
    expect(COMPONENT_CATALOG.every((item) => validCategories.has(item.category))).toBe(true);
    const groupedPaths = COMPONENT_NAV_GROUPS.flatMap((group) =>
      group.items.map((item) => item.path),
    );
    expect(groupedPaths).toHaveLength(COMPONENT_CATALOG.length);
    expect(new Set(groupedPaths)).toEqual(new Set(COMPONENT_CATALOG.map((item) => item.path)));
  });

  it('filters catalog tiles by search query and category chip with AND semantics and resets', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ComponentsPage);
    await fixture.whenStable();

    const host = fixture.nativeElement as HTMLElement;
    const total = COMPONENT_CATALOG.length;
    const status = (): string => host.querySelector('.catalog-count')?.textContent?.trim() ?? '';
    const tileCount = (): number => host.querySelectorAll('.gallery > li').length;

    expect(tileCount()).toBe(total);
    expect(status()).toBe(`Showing ${total} of ${total} components`);

    const chips = [...host.querySelectorAll<HTMLButtonElement>('.catalog-chips hy-chip button')];
    const formsChip = chips.find((btn) => btn.textContent?.trim() === 'Forms and inputs')!;
    formsChip.click();
    await fixture.whenStable();

    const formsExpected = COMPONENT_CATALOG.filter(
      (item) => item.category === 'Forms and inputs',
    ).length;
    expect(tileCount()).toBe(formsExpected);
    expect(status()).toBe(`Showing ${formsExpected} of ${total} components`);

    const searchInput = host.querySelector<HTMLInputElement>('.catalog-search input')!;
    searchInput.value = 'combobox';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();

    expect(tileCount()).toBe(1);
    expect(status()).toBe(`Showing 1 of ${total} components`);

    searchInput.value = 'no-matching-component-xyz';
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.whenStable();

    expect(tileCount()).toBe(0);
    expect(status()).toBe(`Showing 0 of ${total} components`);
    expect(host.querySelector('hy-empty-state')).not.toBeNull();

    const resetBtn = host.querySelector<HTMLButtonElement>('hy-empty-state button')!;
    resetBtn.click();
    await fixture.whenStable();

    expect(tileCount()).toBe(total);
    expect(status()).toBe(`Showing ${total} of ${total} components`);
    fixture.destroy();
  }, 15_000);
});

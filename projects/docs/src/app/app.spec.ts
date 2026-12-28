import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Component } from '@angular/core';
import { App } from './app';
import { COMPONENT_CATEGORIES, COMPONENT_NAV_GROUPS } from './nav';

@Component({ selector: 'docs-stub', template: '' })
class StubPage {}

describe('Docs navigation shell', () => {
  it('groups component links by category with All components pinned at the top', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'components', component: StubPage },
          { path: 'components/combobox', component: StubPage },
        ]),
      ],
    });
    const router = TestBed.inject(Router);
    const fixture = TestBed.createComponent(App);
    await router.navigateByUrl('/components');
    await fixture.whenStable();

    const sidebar = fixture.nativeElement.querySelector('nav.sidebar') as HTMLElement;
    const pinned = sidebar.querySelector<HTMLAnchorElement>('.nav-list--pinned a');
    expect(pinned?.textContent?.trim()).toBe('All components');

    const groups = [...sidebar.querySelectorAll<HTMLDetailsElement>('details.nav-group')];
    expect(groups.map((el) => el.dataset['category'])).toEqual([...COMPONENT_CATEGORIES]);
    const totalGroupedLinks = groups.reduce((sum, el) => sum + el.querySelectorAll('a').length, 0);
    const expectedTotal = COMPONENT_NAV_GROUPS.reduce((sum, g) => sum + g.items.length, 0);
    expect(totalGroupedLinks).toBe(expectedTotal);

    // Collapsing a group and navigating to a component inside it re-expands that group.
    const formsGroup = groups.find((el) => el.dataset['category'] === 'Forms and inputs')!;
    formsGroup.open = false;
    formsGroup.dispatchEvent(new Event('toggle'));
    await fixture.whenStable();
    expect(formsGroup.open).toBe(false);

    await router.navigateByUrl('/components/combobox');
    await fixture.whenStable();
    expect(formsGroup.open).toBe(true);
    fixture.destroy();
  });
});

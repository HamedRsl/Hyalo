import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { TabContent } from '@angular/aria/tabs';
import { Router, provideRouter } from '@angular/router';
import { HY_TABS, HY_PLAIN_TABS, HyTabs, HyPlainTabs } from './tabs';

@Component({ template: '' })
class RoutePage {}

@Component({
  imports: [HY_TABS, TabContent],
  template: `<hy-tabs [(selected)]="selected">
    <hy-tab value="one" label="One" route="/first"
      ><ng-template ngTabContent>Panel</ng-template></hy-tab
    >
    <hy-tab value="two" label="Two" route="/second"
      ><ng-template ngTabContent>Panel</ng-template></hy-tab
    >
    <hy-tab value="three" label="Three" route="/third"
      ><ng-template ngTabContent>Panel</ng-template></hy-tab
    >
    <hy-tab value="local" label="Local only"><ng-template ngTabContent>Panel</ng-template></hy-tab>
  </hy-tabs>`,
})
class Host {
  readonly selected = signal<string | undefined>('one');
}

async function host() {
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  return {
    fixture,
    tabs: fixture.debugElement.query(By.directive(HyTabs)).componentInstance as HyTabs,
  };
}

it('keeps router integration optional and local selection synchronous without a router provider', async () => {
  const { fixture, tabs } = await host();
  tabs.select('local');
  expect(tabs.selected()).toBe('local');
  tabs.select('two');
  expect(tabs.selected()).toBe('two');
  await fixture.whenStable();
  expect(tabs.selected()).toBe('two');
});

it('navigates through the real optional Router and preserves redirect and externally controlled URL selection', async () => {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([
        { path: 'first', component: RoutePage },
        { path: 'second', redirectTo: 'target', pathMatch: 'full' },
        { path: 'target', component: RoutePage },
        { path: 'third', component: RoutePage },
      ]),
    ],
  });
  const router = TestBed.inject(Router);
  await router.navigateByUrl('/third');
  const { fixture, tabs } = await host();
  expect(router.url).toBe('/third'); // mounting controlled tabs does not redirect an existing URL
  fixture.componentInstance.selected.set('three');
  await fixture.whenStable();
  expect(tabs.isActive('three')).toBe(true);
  tabs.select('two');
  await fixture.whenStable();
  expect(router.url).toBe('/target');
  expect(tabs.isActive('two')).toBe(true);
  await router.navigateByUrl('/first'); // external navigation, e.g. host history handling
  fixture.componentInstance.selected.set('one');
  await fixture.whenStable();
  expect(router.url).toBe('/first');
  expect(tabs.isActive('one')).toBe(true);
});

it('reports rejected Router navigation through the existing error output without stranding the selected tab', async () => {
  const failure = new Error('Rejected navigation');
  TestBed.configureTestingModule({
    providers: [
      { provide: Router, useValue: { navigateByUrl: vi.fn().mockRejectedValue(failure) } },
    ],
  });
  const { fixture, tabs } = await host();
  const errors: unknown[] = [];
  tabs.transitionError.subscribe((error) => errors.push(error));
  tabs.select('two');
  await fixture.whenStable();
  expect(errors).toEqual([failure]);
  expect(tabs.selected()).toBe('two');
});

@Component({
  imports: [HY_PLAIN_TABS, TabContent],
  template: `<hy-tabs [(selected)]="selected"
    ><hy-tab value="one" label="One"><ng-template ngTabContent>First</ng-template></hy-tab
    ><hy-tab value="two" label="Two" route="/second"
      ><ng-template ngTabContent>Second</ng-template></hy-tab
    ><hy-tab value="disabled" label="Disabled" disabled
  /></hy-tabs>`,
})
class PlainHost {
  readonly selected = signal<string | undefined>('one');
}
it('the explicitly plain component uses the same model, skips disabled tabs and never navigates the installed Router', async () => {
  const navigate = vi.fn().mockResolvedValue(true);
  TestBed.configureTestingModule({
    providers: [{ provide: Router, useValue: { navigateByUrl: navigate } }],
  });
  const fixture = TestBed.createComponent(PlainHost);
  await fixture.whenStable();
  const plain = fixture.debugElement.query(By.directive(HyPlainTabs))
    .componentInstance as HyPlainTabs;
  plain.select('disabled');
  expect(plain.selected()).toBe('one');
  plain.select('two');
  await fixture.whenStable();
  expect(fixture.componentInstance.selected()).toBe('two');
  expect(plain.isActive('two')).toBe(true);
  expect(navigate).not.toHaveBeenCalled();
  expect(fixture.nativeElement.textContent).toContain('Second');
});

it('ignores a late route rejection after a newer local selection or fixture destruction', async () => {
  let reject!: (error: unknown) => void;
  const navigate = vi.fn(
    () =>
      new Promise<boolean>((_, fail) => {
        reject = fail;
      }),
  );
  TestBed.configureTestingModule({
    providers: [{ provide: Router, useValue: { navigateByUrl: navigate } }],
  });
  const { fixture, tabs } = await host();
  const errors: unknown[] = [];
  tabs.transitionError.subscribe((error) => errors.push(error));
  tabs.select('two');
  tabs.select('local');
  reject(new Error('stale'));
  await Promise.resolve();
  expect(errors).toEqual([]);
  tabs.select('three');
  fixture.destroy();
  reject(new Error('destroyed'));
  await Promise.resolve();
  expect(errors).toEqual([]);
});

// Purpose-built SSR regression fixture: keep the two hydration boundaries visible together.
/* eslint-disable @angular-eslint/component-max-inline-declarations */
import { Component, inject, signal, afterNextRender } from '@angular/core';

import { provideClientHydration, withIncrementalHydration } from '@angular/platform-browser';
import { HY_COPY_MESSAGES, HyCopy } from '@hyalo/angular/copy';
import { ɵHY_SELECT_LOADER } from '@hyalo/angular/lazy-select';
import { HyPagination } from '@hyalo/angular/pagination';
import { HySelect } from '../../hyalo/select/select';
import { HyFidelity, localeMessages, provideHyalo } from '@hyalo/angular/core';

@Component({
  selector: 'docs-hydration-choice',
  imports: [HySelect],
  template: `<hy-select [options]="options" [(value)]="value" name="choice" nativeOnLowFidelity />
    <output class="model">{{ value() }}</output>`,
})
export class HydrationChoice {
  readonly value = signal<string | null>('first');
  readonly options = [
    { value: 'first', label: 'First' },
    { value: 'second', label: 'Second' },
    { value: 'third', label: 'Third' },
  ];
}

@Component({
  selector: 'docs-hydration-fixture',
  imports: [HydrationChoice, HyCopy, HyPagination],
  template: `<main>
    <hy-copy id="localized-copy" locale="de-AT" text="Hyalo" />
    <section id="eager"><docs-hydration-choice /></section>
    @defer (hydrate on interaction) {
      <section id="deferred"><docs-hydration-choice /></section>
    }
    <section id="lazy"><hy-pagination [total]="50" [pageSizes]="[10, 20]" /></section>
    <button id="count" type="button" (click)="clicks.set(clicks() + 1)">Count</button>
    <output id="clicks">{{ clicks() }}</output>
    <button id="outside" type="button">Outside</button>
    <button id="low" type="button" (click)="fidelity.setTier('low')">Low</button>
    <button id="high" type="button" (click)="fidelity.setTier('high')">High</button>
    <output id="tier">{{ fidelity.tier() }}</output>
    <output id="booted">{{ booted() }}</output>
  </main>`,
})
export class HydrationFixture {
  readonly fidelity = inject(HyFidelity);
  readonly booted = signal(false);
  readonly clicks = signal(0);
  constructor() {
    afterNextRender(() => {
      const saved = localStorage.getItem('docs-hydration-tier');
      if (saved === 'high' || saved === 'medium' || saved === 'low') this.fidelity.setTier(saved);
      this.booted.set(true);
    });
  }
}

export const hydrationProviders = [
  provideClientHydration(withIncrementalHydration()),
  // The Select of Pagination never arrives, which must not hold back the replay of early clicks.
  { provide: ɵHY_SELECT_LOADER, useValue: () => new Promise(() => undefined) },
  provideHyalo({ messages: [localeMessages('de', HY_COPY_MESSAGES, { label: 'Kopieren' })] }),
];

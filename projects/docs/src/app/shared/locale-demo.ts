import { ChangeDetectionStrategy, Component } from '@angular/core';
import { localeMessages, provideHyalo } from '@hyalo/angular/core';
import { HY_COPY_MESSAGES, HyCopy } from '@hyalo/angular/copy';
import { HY_SEARCH_FIELD_MESSAGES, HySearchField } from '@hyalo/angular/search-field';

/** German text added by the app. Hyalo itself ships only English and Persian. */
@Component({
  selector: 'docs-locale-demo',
  imports: [HyCopy, HySearchField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    provideHyalo({
      messages: [
        localeMessages('de', HY_SEARCH_FIELD_MESSAGES, {
          placeholder: 'Suchen',
          clear: 'Leeren',
          clearLabel: 'Suche leeren',
          searching: 'Suche läuft',
        }),
        localeMessages('de', HY_COPY_MESSAGES, {
          label: 'Kopieren',
          copiedLabel: 'Kopiert',
          failedLabel: 'Kopieren fehlgeschlagen. Text markieren und kopieren.',
        }),
      ],
    }),
  ],
  template: `<div class="demo" lang="de" dir="ltr">
    <hy-search-field label="Rechnungen suchen" value="2026" locale="de" />
    <hy-copy text="RE-2026-0042" locale="de"><code>RE-2026-0042</code></hy-copy>
  </div>`,
  styles: '.demo { display: flex; flex-wrap: wrap; align-items: center; gap: var(--hy-space-4); }',
})
export class DocsLocaleDemo {}

import { EXAMPLES } from './examples/foundations';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HyCodeBlock } from '@hyalo/angular/code-block';
import { HyMaterialDirective, type HyMaterial } from '@hyalo/angular/core';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsExample } from '../shared/example';
import { DocsLocaleDemo } from '../shared/locale-demo';
import { DocsPage } from '../shared/page';

@Component({
  selector: 'docs-foundations',
  imports: [
    DocsPage,
    DocsExample,
    DocsApiTable,
    DocsLocaleDemo,
    HyCodeBlock,
    HyMaterialDirective,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './foundations.html',
  styleUrl: './foundations.css',
})
export default class FoundationsPage {
  protected readonly examples = EXAMPLES;

  protected readonly swatches = [
    '--hy-bg',
    '--hy-surface-1',
    '--hy-surface-3',
    '--hy-ink',
    '--hy-ink-2',
    '--hy-ink-3',
    '--hy-primary',
    '--hy-primary-wash',
    '--hy-success',
    '--hy-warning',
    '--hy-danger',
    '--hy-line-strong',
  ];
  protected readonly materials: HyMaterial[] = ['clear', 'frosted', 'tinted', 'solid'];

  protected readonly paletteCode = `// angular.json, once per palette: built and minified, but not injected
{ "input": "node_modules/@hyalo/angular/styles/palettes/ocean.css",
  "bundleName": "palette-ocean", "inject": false }

// anywhere in the app
const palette = inject(HyPalette);
palette.preload('ocean');   // fetch on hover or focus
palette.use('ocean');       // apply once loaded
palette.use(null);          // back to the built-in palette`;
  protected readonly providerCode = `@Component({
  selector: 'app-checkout',
  providers: [provideHyalo({ material: 'solid', size: 'lg' })],
})`;
  protected readonly localeCode = `// app.config.ts: text that every page uses
import { localeMessages, provideHyalo } from '@hyalo/angular/core';
import { HY_COPY_MESSAGES } from '@hyalo/angular/copy';

provideHyalo({
  locale: 'de',
  messages: [
    localeMessages('de', HY_COPY_MESSAGES, { label: 'Kopieren', copiedLabel: 'Kopiert' }),
  ],
});

// search-page.ts, loaded lazily: its text stays in its own chunk
import { HY_SEARCH_FIELD_MESSAGES } from '@hyalo/angular/search-field';

@Component({
  providers: [
    provideHyalo({
      messages: [localeMessages('de', HY_SEARCH_FIELD_MESSAGES, { placeholder: 'Suchen' })],
    }),
  ],
})
export class SearchPage {}`;
  protected readonly configRows: ApiRow[] = [
    {
      name: 'material',
      type: 'HyMaterial',
      default: "'frosted'",
      description: 'Default glass for surfaces.',
    },
    {
      name: 'size',
      type: "'sm' | 'md' | 'lg'",
      default: "'md'",
      description: 'Default control size.',
    },
    {
      name: 'tone',
      type: 'HyTone',
      default: "'primary'",
      description: 'Default colour role for buttons.',
    },
    {
      name: 'fidelity',
      type: 'HyFidelityTier',
      description: 'Forces a tier instead of detecting it.',
    },
    {
      name: 'locale',
      type: 'string',
      default: "'en'",
      description: 'Starting locale of HyLocale. Blank or invalid values become English.',
    },
    {
      name: 'messages',
      type: 'HyLocaleMessagesEntry[]',
      description: 'Text for more languages, made with localeMessages(). Parents are kept.',
    },
    { name: 'gsap', type: '() => Promise<HyGsap>', description: 'Loads GSAP on demand. Optional.' },
  ];
}

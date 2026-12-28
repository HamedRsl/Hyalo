import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { HyDigits, normalizeSearch } from '@hyalo/angular/core';
import { HySceneLightDirective, HyFlip, HyStagger } from '@hyalo/angular/motion';
import { HyNumberTicker } from '@hyalo/angular/number-ticker';
import { HyBorderBeam } from '@hyalo/angular/border-beam';
import { HyCopy } from '@hyalo/angular/copy';
import { HyProgressiveBlur } from '@hyalo/angular/progressive-blur';
import { HyCodeBlock } from '@hyalo/angular/code-block';
import { HyCard } from '@hyalo/angular/card';
import { HyButton } from '@hyalo/angular/button';
import {
  HyFilterBar,
  encodeFilters,
  type HyFilterClause,
  type HyFilterField,
} from '@hyalo/angular/filter';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsImport } from '../shared/import';
import { DocsPage } from '../shared/page';
import { DocsTokens } from '../shared/tokens-table';
type Clause = HyFilterClause<{ query: { readonly operator: 'contains'; readonly value: string } }>;
@Component({
  selector: 'docs-extensions',
  imports: [
    DocsPage,
    DocsImport,
    DocsApiTable,
    DocsTokens,
    HyDigits,
    HySceneLightDirective,
    HyFlip,
    HyStagger,
    HyNumberTicker,
    HyBorderBeam,
    HyCopy,
    HyProgressiveBlur,
    HyCodeBlock,
    HyCard,
    HyButton,
    HyFilterBar,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './extensions.html',
  styleUrl: './extensions.css',
})
export default class ExtensionsPage {
  readonly feature = input('motion-layout');
  protected readonly heading = computed(
    () =>
      (
        ({
          'number-ticker': 'Number ticker',
          'border-beam': 'Border beam',
          copy: 'Copy and snippet',
          filter: 'Faceted filter bar',
          'progressive-blur': 'Progressive blur',
        }) as Record<string, string>
      )[this.feature()] ?? 'Shared motion and input contracts',
  );
  protected readonly value = signal(1200);
  protected readonly expanded = signal(false);
  protected readonly toggle = (): void => this.expanded.update((value) => !value);
  protected readonly clauses = signal<readonly Clause[]>([]);
  protected readonly fields: readonly HyFilterField<Clause>[] = [
    {
      field: 'query',
      label: 'Search',
      create: (id, value) => ({ id, field: 'query', operator: 'contains', value }),
    },
  ];
  protected readonly encoded = computed(() => encodeFilters(this.clauses()));
  protected readonly projects = [
    'Website refresh',
    'Design system',
    'Mobile launch',
    'Brand guidelines',
  ];
  protected readonly filteredProjects = computed(() => {
    const query = normalizeSearch(
      String(this.clauses().find((clause) => clause.field === 'query')?.value ?? ''),
    );
    const words = query.split(/\s+/).filter(Boolean);
    return this.projects.filter((name) =>
      words.every((word) => normalizeSearch(name).includes(word)),
    );
  });
  protected readonly lines = Array.from(
    { length: 12 },
    (_, i) => `Native scrolling content, row ${i + 1}`,
  );
  protected readonly tickerCode = '<hy-number-ticker [value]="revenue()" locale="fa" animate />';
  protected readonly beamCode =
    '<hy-card style="position:relative"><hy-border-beam animated />Featured plan</hy-card>';
  protected readonly copyCode = '<hy-copy [text]="address()" label="Copy address" />';
  protected readonly blurCode = '<hy-progressive-blur edge="top" />';
  protected readonly filterCode =
    "import { HyFilterBar, type HyFilterClause, encodeFilters, decodeFilters } from '@hyalo/angular/filter';";
  protected readonly motionCode =
    "import { HyFlip, HyStagger, HySceneLightDirective } from '@hyalo/angular/motion';\nimport { HyDigits } from '@hyalo/angular/core';";
  protected readonly tickerImport =
    "import { HyNumberTicker } from '@hyalo/angular/number-ticker';";
  protected readonly beamImport = "import { HyBorderBeam } from '@hyalo/angular/border-beam';";
  protected readonly copyImport = "import { HyCopy } from '@hyalo/angular/copy';";
  protected readonly blurImport =
    "import { HyProgressiveBlur } from '@hyalo/angular/progressive-blur';";
  protected readonly tickerRows: readonly ApiRow[] = [
    { name: 'value', type: 'number', description: 'Required numeric value to format and display.' },
    { name: 'locale', type: 'string', description: 'Overrides the active Hyalo locale.' },
    {
      name: 'format',
      type: 'Intl.NumberFormatOptions',
      default: '{ maximumFractionDigits: 0 }',
      description: 'Formatting options passed to Intl.NumberFormat.',
    },
    {
      name: 'animate',
      type: 'boolean',
      default: 'false',
      description: 'Enables interruptible transition between values when motion is allowed.',
    },
    {
      name: 'prefix / suffix',
      type: 'string',
      default: "''",
      description: 'Optional text around the value.',
    },
    {
      name: 'loading / loadingLabel',
      type: 'boolean / string',
      default: 'false',
      description: 'Shows a loading placeholder and screen-reader label.',
    },
    {
      name: 'valueTemplate / loadingTemplate',
      type: 'TemplateRef',
      description: 'Custom templates for rendered values and loading state.',
    },
  ];
  protected readonly beamRows: readonly ApiRow[] = [
    {
      name: 'animated',
      type: 'boolean',
      default: 'false',
      description: 'Opt-in border highlight animation when motion is allowed.',
    },
  ];
  protected readonly copyRows: readonly ApiRow[] = [
    { name: 'text', type: 'string', description: 'Required text written to the clipboard.' },
    { name: 'label', type: 'string', description: 'Button label; defaults to the active locale.' },
    {
      name: 'copiedLabel / failedLabel',
      type: 'string',
      description: 'Status announcement text after copy succeeds or fails.',
    },
    { name: 'locale', type: 'string', description: 'Overrides the active Hyalo locale.' },
    {
      name: 'completed',
      type: 'output<boolean>',
      description: 'Emits true when copy succeeds and false on clipboard failure.',
    },
  ];
  protected readonly filterRows: readonly ApiRow[] = [
    {
      name: 'fields',
      type: 'readonly HyFilterField<C>[]',
      description: 'Required typed field definitions for available filters.',
    },
    {
      name: 'clauses',
      type: 'readonly C[]',
      default: '[]',
      description: 'Two-way model of active filter clauses combined with AND semantics.',
    },
    {
      name: 'label',
      type: 'string',
      description: 'Accessible label for the filter bar region.',
    },
    {
      name: 'clearLabel / removeLabel / anyLabel / activeLabel',
      type: 'string',
      description: 'Optional localized control and status labels.',
    },
    {
      name: 'encodeFilters / decodeFilters',
      type: 'functions',
      description: 'Serialize and restore filter clauses for URLs or saved views.',
    },
  ];
  protected readonly blurRows: readonly ApiRow[] = [
    {
      name: 'edge',
      type: "'top' | 'bottom'",
      default: "'top'",
      description: 'Scroll container edge softened by the progressive blur overlay.',
    },
  ];
}

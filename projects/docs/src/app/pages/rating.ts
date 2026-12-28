import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { HyField } from '@hyalo/angular/field';
import { HyRating } from '@hyalo/angular/rating';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';
import { DocsImport } from '../shared/import';
import { EXAMPLE } from './examples/rating';
@Component({
  selector: 'docs-rating-page',
  imports: [DocsPage, DocsExample, DocsImport, DocsApiTable, HyField, HyRating],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './rating.html',
})
export default class HyRatingPage {
  protected readonly examples = [EXAMPLE] as const;
  protected readonly rating = signal(0);
  protected readonly rows: readonly ApiRow[] = [
    {
      name: 'value',
      type: 'number',
      default: '0',
      description: 'Selected score (0 means unrated).',
    },
    { name: 'max', type: 'number', default: '5', description: 'Maximum score from 1 to 10.' },
    {
      name: 'step',
      type: 'number',
      default: '1',
      description: 'Increment step between 0.1 and 1.',
    },
    {
      name: 'clearable',
      type: 'boolean',
      default: 'false',
      description: 'Allows clearing the score by selecting the active choice again.',
    },
    { name: 'locale', type: 'string', description: 'Overrides the active Hyalo locale.' },
  ];
}

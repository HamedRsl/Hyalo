import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { HyField } from '@hyalo/angular/field';
import { HySlider } from '@hyalo/angular/slider';
import { HyRangeSlider } from '@hyalo/angular/range-slider';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';
import { DocsImport } from '../shared/import';
import { EXAMPLE } from './examples/slider';
@Component({
  selector: 'docs-slider-page',
  imports: [DocsPage, DocsExample, DocsImport, DocsApiTable, HyField, HySlider, HyRangeSlider],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './slider.html',
})
export default class HySliderPage {
  protected readonly examples = [EXAMPLE] as const;
  protected readonly amount = signal(40);
  protected readonly range = signal<readonly [number, number]>([20, 80]);
  protected readonly rows: readonly ApiRow[] = [
    {
      name: 'HySlider.value',
      type: 'number',
      default: '0',
      description: 'Selected numeric value model.',
    },
    {
      name: 'HySlider.min / max / step',
      type: 'number',
      default: '0 / 100 / 1',
      description: 'Bounds and step increment for the single-thumb range control.',
    },
    {
      name: 'HyRangeSlider.value',
      type: 'readonly [number, number]',
      description: 'Selected lower and upper bound tuple model.',
    },
    {
      name: 'HyRangeSlider.minValue / maxValue / step',
      type: 'number',
      default: '0 / 100 / 1',
      description: 'Bounds and step increment for the dual-thumb range control.',
    },
  ];
}

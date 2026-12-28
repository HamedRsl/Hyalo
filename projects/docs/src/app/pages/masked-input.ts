import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { HyField } from '@hyalo/angular/field';
import { HyMaskedInput } from '@hyalo/angular/masked-input';
import { HyPhoneInput } from '@hyalo/angular/phone-input';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';
import { DocsImport } from '../shared/import';
import { EXAMPLE } from './examples/masked-input';
@Component({
  selector: 'docs-masked-input-page',
  imports: [DocsPage, DocsExample, DocsImport, DocsApiTable, HyField, HyMaskedInput, HyPhoneInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './masked-input.html',
})
export default class HyMaskedInputPage {
  protected readonly examples = [EXAMPLE] as const;
  protected readonly phone = signal('09123456789');
  protected readonly identifier = signal('0012345678');
  protected readonly deferred = signal('');
  protected readonly referenceLetters = { A: /[a-z]/i };
  protected readonly rows: readonly ApiRow[] = [
    {
      name: 'value',
      type: 'string',
      default: "''",
      description: 'Canonical unformatted string value preserving leading zeros.',
    },
    {
      name: 'mask',
      type: 'string',
      description: 'Mask pattern on HyMaskedInput where # matches a digit.',
    },
    {
      name: 'definitions',
      type: 'Record<string, RegExp>',
      description: 'Custom character classes for additional mask placeholders.',
    },
    {
      name: 'commitOn',
      type: "'input' | 'blur' | 'complete'",
      default: "'input'",
      description: 'Controls when the model value updates.',
    },
    {
      name: 'incompletePolicy',
      type: "'keep' | 'clear'",
      default: "'keep'",
      description: 'Determines whether incomplete values clear on blur.',
    },
    {
      name: 'autocomplete',
      type: 'string',
      description: 'Native autocomplete attribute forwarded to the input.',
    },
    {
      name: 'HyPhoneInput',
      type: 'component',
      description: 'Accepts 09, +98, and 0098 phone formats and normalizes the canonical string.',
    },
  ];
}

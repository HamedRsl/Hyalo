import { EXAMPLES } from './examples/select';
import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { FormField, form, required } from '@angular/forms/signals';
import { HyCodeBlock } from '@hyalo/angular/code-block';
import { HY_TEXT_FIELD } from '@hyalo/angular/field';
import { HySelect, type HySelectPage } from '@hyalo/angular/select';
import { RouterLink } from '@angular/router';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsExample } from '../shared/example';
import { DocsPage } from '../shared/page';
import { DocsTokens } from '../shared/tokens-table';

@Component({
  selector: 'docs-select-page',
  imports: [
    DocsPage,
    DocsTokens,
    DocsExample,
    DocsApiTable,
    HyCodeBlock,
    HY_TEXT_FIELD,
    HySelect,
    FormField,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './select.html',
})
export default class SelectPage {
  protected readonly examples = EXAMPLES;

  protected readonly model = signal<{ strap: string | null }>({ strap: null });
  protected readonly f = form(this.model, (p) => required(p.strap, { message: 'Pick a strap' }));
  protected readonly size = signal<string | null>('40');
  protected readonly country = signal<string | null>('de');
  protected readonly draftFeedback = signal('');
  protected readonly createTag = (text: string): string | undefined =>
    text.length >= 3 ? text : undefined;
  protected readonly loadTags = async (): Promise<HySelectPage<string>> => ({
    options: [],
    hasMore: false,
  });
  protected readonly straps = [
    { value: 'leather', label: 'Leather' },
    { value: 'steel', label: 'Steel bracelet' },
    { value: 'nato', label: 'Nylon' },
    { value: 'rubber', label: 'Rubber', disabled: true },
  ];
  protected readonly sizes = [
    { value: '38', label: '38 mm' },
    { value: '40', label: '40 mm' },
    { value: '42', label: '42 mm' },
  ];
  protected readonly resetChoices = [
    { value: 'steel', label: 'Steel' },
    { value: null, label: 'Reset selection' },
  ];
  protected readonly countries = [
    { value: 'de', label: 'Germany' },
    { value: 'fr', label: 'France' },
    { value: 'ir', label: 'Iran' },
    { value: 'nl', label: 'Netherlands' },
  ];

  protected readonly code = `straps = [
  { value: 'leather', label: 'Leather' },
  { value: 'steel', label: 'Steel bracelet' },
  { value: 'rubber', label: 'Rubber', disabled: true },
];

<hy-field label="Strap">
  <hy-select [options]="straps" [formField]="f.strap" placeholder="Choose a strap" />
</hy-field>`;
  protected readonly testingCode = `import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { HySelectHarness } from '@hyalo/angular/select/testing';

it('saves the chosen strap', async () => {
  const fixture = TestBed.createComponent(CheckoutForm);
  const loader = TestbedHarnessEnvironment.loader(fixture);
  const strap = await loader.getHarness(HySelectHarness.with({ label: 'Strap' }));

  await strap.clickOptions({ text: 'Steel bracelet' });

  expect(await strap.getValueText()).toBe('Steel bracelet');
});`;
  protected readonly harnessRows: ApiRow[] = [
    {
      name: 'with(filters)',
      type: 'HySelectHarnessFilters',
      description:
        'Matches label and disabled. With a field label and the label input, the label is both, joined by a space.',
    },
    {
      name: 'clickOptions(filters)',
      type: 'Promise<void>',
      description:
        'Opens the dropdown and clicks the first option that matches. Fails if none does.',
    },
    {
      name: 'getOptions(filters)',
      type: 'Promise<HySelectOptionHarness[]>',
      description:
        'Options of the open dropdown, filtered by text, isSelected and disabled. Fails while closed.',
    },
    {
      name: 'getValueText() / isEmpty()',
      type: 'Promise<string> / Promise<boolean>',
      description:
        'The selected text, or the placeholder while nothing is selected. isEmpty() follows the value, not the label: it is true only when the value is null or undefined, so a bound value whose option is not loaded is not empty.',
    },
    {
      name: 'open() / close() / isOpen()',
      type: 'Promise<void> / Promise<boolean>',
      description: 'Opens with a click and closes with Escape, like a person would.',
    },
    {
      name: 'getLabel() / isDisabled() / isRequired()',
      type: 'Promise<string> / Promise<boolean>',
      description: 'The accessible name and state.',
    },
    {
      name: 'focus() / blur() / isFocused()',
      type: 'Promise<void> / Promise<boolean>',
      description: 'blur() marks a form field as touched.',
    },
    {
      name: 'HySelectOptionHarness',
      type: 'getText() / isSelected() / isDisabled() / click()',
      description: 'One option in the open dropdown.',
    },
  ];
  protected readonly rows: ApiRow[] = [
    {
      name: 'panelContainer',
      type: 'HTMLElement',
      description: 'Optional DOM parent for the custom dropdown on browsers with Popover support.',
    },
    {
      name: 'options',
      type: 'HySelectOption<T>[]',
      description: 'Required. value, label and disabled.',
    },
    {
      name: 'value',
      type: 'model<T | null>',
      description: 'Selected value, or null when empty. Works with [formField].',
    },
    {
      name: 'placeholder',
      type: 'string',
      default: "'Select' (localized)",
      description: 'Shown while nothing is selected.',
    },
    {
      name: 'locale / labels',
      type: 'string / Partial<HySelectLabels>',
      default: 'Hyalo locale / {}',
      description:
        'Built-in text follows the locale, in English or Persian. labels replaces the loading and retry text.',
    },
    {
      name: 'native',
      type: 'boolean',
      default: 'false',
      description: 'Always render a native select.',
    },
    {
      name: 'nativeOnLowFidelity',
      type: 'boolean',
      default: 'false',
      description: 'Switch to the platform picker on low fidelity.',
    },
    {
      name: 'disabled',
      type: 'boolean',
      default: 'false',
      description: 'Set by Signal Forms when bound.',
    },
    {
      name: 'required, invalid, touched, errors',
      type: '',
      description: 'Set by Signal Forms. Set them by hand without forms.',
    },
  ];
}

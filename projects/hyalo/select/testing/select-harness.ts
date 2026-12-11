import {
  type BaseHarnessFilters,
  ComponentHarness,
  type HarnessLoader,
  HarnessPredicate,
  TestKey,
  parallel,
  type TestElement,
} from '@angular/cdk/testing';

/** Filters for finding a select. */
export interface HySelectHarnessFilters extends BaseHarnessFilters {
  /** Matches the field label, or the `label` input of a standalone select. */
  readonly label?: string | RegExp;
  readonly disabled?: boolean;
}

/** Filters for finding an option in an open select. */
export interface HySelectOptionHarnessFilters extends BaseHarnessFilters {
  readonly text?: string | RegExp;
  readonly isSelected?: boolean;
  readonly disabled?: boolean;
}

/** Harness for one option in an open `hy-select` dropdown. */
export class HySelectOptionHarness extends ComponentHarness {
  static hostSelector = '.hy-select__option';

  static with(options: HySelectOptionHarnessFilters = {}): HarnessPredicate<HySelectOptionHarness> {
    return new HarnessPredicate(HySelectOptionHarness, options)
      .addOption('text', options.text, (harness, text) =>
        HarnessPredicate.stringMatches(harness.getText(), text),
      )
      .addOption(
        'isSelected',
        options.isSelected,
        async (harness, selected) => (await harness.isSelected()) === selected,
      )
      .addOption(
        'disabled',
        options.disabled,
        async (harness, disabled) => (await harness.isDisabled()) === disabled,
      );
  }

  async getText(): Promise<string> {
    return (await this.host()).text();
  }

  async isSelected(): Promise<boolean> {
    return (await (await this.host()).getAttribute('aria-selected')) === 'true';
  }

  async isDisabled(): Promise<boolean> {
    return (await (await this.host()).getAttribute('aria-disabled')) === 'true';
  }

  async click(): Promise<void> {
    await (await this.host()).click();
  }
}

/**
 * Harness for the themed `hy-select` dropdown. A select that renders the
 * native picker (`native`, or `nativeOnLowFidelity` on the low tier) is not
 * matched; test it as a plain `<select>`.
 */
export class HySelectHarness extends ComponentHarness {
  static hostSelector = 'hy-select:not([data-native])';

  static with(options: HySelectHarnessFilters = {}): HarnessPredicate<HySelectHarness> {
    return new HarnessPredicate(HySelectHarness, options)
      .addOption('label', options.label, (harness, label) =>
        HarnessPredicate.stringMatches(harness.getLabel(), label),
      )
      .addOption(
        'disabled',
        options.disabled,
        async (harness, disabled) => (await harness.isDisabled()) === disabled,
      );
  }

  /** The accessible name, without the value and the required marker. */
  async getLabel(): Promise<string> {
    const trigger = await this.trigger();
    const [label, labelledBy, id] = await parallel(() => [
      trigger.getAttribute('aria-label'),
      trigger.getAttribute('aria-labelledby'),
      trigger.getProperty<string>('id'),
    ]);
    const ids = labelledBy?.split(/\s+/).filter(Boolean) ?? [];
    if (!ids.length) return label ?? '';
    // As in the accessible name, aria-labelledby wins. The trigger lists its own id
    // after the field label, and stands for its aria-label there, not its value.
    const root = this.documentRootLocatorFactory();
    const parts = await parallel(() =>
      ids.map(async (part) => {
        if (part === id) return label ?? '';
        const element = await root.locatorForOptional(`[id="${part}"]`)();
        return element ? element.text({ exclude: '[aria-hidden="true"]' }) : '';
      }),
    );
    return parts.filter(Boolean).join(' ');
  }

  /** The selected option's text, or the placeholder while nothing is selected. */
  async getValueText(): Promise<string> {
    await this.trigger();
    return (await this.locatorFor('.hy-select__value')()).text();
  }

  /** Whether the value is null or undefined, whatever the trigger shows. */
  async isEmpty(): Promise<boolean> {
    await this.trigger();
    return (await (await this.host()).getAttribute('data-empty')) === 'true';
  }

  async isDisabled(): Promise<boolean> {
    return (await (await this.trigger()).getAttribute('aria-disabled')) === 'true';
  }

  async isRequired(): Promise<boolean> {
    return (await (await this.trigger()).getAttribute('aria-required')) === 'true';
  }

  async isOpen(): Promise<boolean> {
    return (await (await this.trigger()).getAttribute('aria-expanded')) === 'true';
  }

  async open(): Promise<void> {
    if (!(await this.isOpen())) await (await this.trigger()).click();
  }

  async close(): Promise<void> {
    if (await this.isOpen()) await (await this.trigger()).sendKeys(TestKey.ESCAPE);
  }

  /** Options of the open dropdown. With `virtualized`, only the rendered ones. */
  async getOptions(filters: HySelectOptionHarnessFilters = {}): Promise<HySelectOptionHarness[]> {
    return (await this.panel()).getAllHarnesses(HySelectOptionHarness.with(filters));
  }

  /** Opens the dropdown and clicks the first option that matches, like MatSelectHarness. */
  async clickOptions(filters: HySelectOptionHarnessFilters = {}): Promise<void> {
    if (await this.isDisabled()) throw new Error('HySelectHarness: the select is disabled.');
    await this.open();
    await (await (await this.panel()).getHarness(HySelectOptionHarness.with(filters))).click();
  }

  async focus(): Promise<void> {
    await (await this.trigger()).focus();
  }

  async blur(): Promise<void> {
    await (await this.trigger()).blur();
  }

  async isFocused(): Promise<boolean> {
    return (await this.trigger()).isFocused();
  }

  private async trigger(): Promise<TestElement> {
    // The fidelity tier can switch a matched select to the native picker later.
    if ((await (await this.host()).getAttribute('data-native')) !== null)
      throw new Error('HySelectHarness: this select now renders the native picker.');
    return this.locatorFor('.hy-select__trigger')();
  }

  // The dropdown renders in an overlay, outside the host element.
  private async panel(): Promise<HarnessLoader> {
    const listbox = await (await this.trigger()).getAttribute('aria-controls');
    if (!listbox) throw new Error('HySelectHarness: open the select before reading its options.');
    return this.documentRootLocatorFactory().harnessLoaderFor(`[id="${listbox}"]`);
  }
}

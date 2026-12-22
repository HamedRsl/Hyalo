import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { manualChangeDetection } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { FormField, form, required } from '@angular/forms/signals';
import { HyFidelity, provideHyalo } from '@hyalo/angular/core';
import { HY_TEXT_FIELD } from '@hyalo/angular/field';
import {
  HySelect,
  type HySelectOption,
  type HySelectPage,
  type HySelectPageRequest,
} from '@hyalo/angular/select';
import { HySelectHarness } from '@hyalo/angular/select/testing';

@Component({
  imports: [HY_TEXT_FIELD, HySelect, FormField],
  template: `
    <hy-field label="Strap">
      <hy-select [options]="straps" [formField]="f.strap" placeholder="Choose a strap" />
    </hy-field>
    <hy-field label="کشور">
      <hy-select [options]="countries" [disabled]="countryDisabled()" />
    </hy-field>
    <hy-select label="Size" [options]="sizes" value="40" nativeOnLowFidelity />
    <hy-select native label="Native size" [options]="sizes" />
    <hy-select label="Year" [options]="years" [virtualized]="true" />
    <hy-field hint="No label">
      <hy-select [options]="sizes" />
    </hy-field>
    <hy-field label="Band">
      <hy-select label="width" [options]="sizes" />
    </hy-field>
  `,
})
class Host {
  readonly countryDisabled = signal(false);
  readonly model = signal<{ strap: string | null }>({ strap: null });
  readonly f = form(this.model, (p) => required(p.strap));
  readonly straps = [
    { value: 'leather', label: 'Leather' },
    { value: 'steel', label: 'Steel' },
    { value: 'rubber', label: 'Rubber', disabled: true },
  ];
  readonly countries = [
    { value: 'ir', label: 'ایران' },
    { value: 'de', label: 'آلمان' },
  ];
  readonly years = Array.from({ length: 100 }, (_, i) => ({
    value: 1990 + i,
    label: String(1990 + i),
  }));
  readonly sizes = [
    { value: '38', label: '38 mm' },
    { value: '40', label: '40 mm' },
  ];
}

@Component({
  imports: [HySelect],
  template: `
    <ng-template #chosen let-value let-option="option">{{
      option?.label ?? 'Tag ' + value
    }}</ng-template>
    <hy-select
      label="Tag"
      [options]="none"
      [loadPage]="loadPage"
      [value]="tag()"
      [selectedTemplate]="chosen"
    />
    <hy-select label="Owner" [options]="none" [loadPage]="loadPage" [value]="null" />
    <hy-select label="Unbound" [options]="none" [loadPage]="loadPage" />
  `,
})
class PagedHost {
  readonly tag = signal<string | null>('archived');
  readonly none: readonly HySelectOption<string | null>[] = [];
  /** Page requests held until the test releases them. */
  readonly waiting: (() => void)[] = [];
  // The bound tag is on the second page, which is never loaded.
  readonly loadPage = async ({
    offset,
  }: HySelectPageRequest): Promise<HySelectPage<string | null>> => {
    await new Promise<void>((resolve) => this.waiting.push(resolve));
    return offset === 0
      ? {
          options: [
            { value: null, label: 'Unassigned' },
            { value: 'new', label: 'New' },
          ],
          hasMore: true,
        }
      : { options: [{ value: 'archived', label: 'Archived' }], hasMore: false };
  };
}

describe('HySelectHarness', () => {
  async function setup() {
    // The detected tier follows the machine's cores, and Size falls back to native on low.
    TestBed.configureTestingModule({ providers: [provideHyalo({ fidelity: 'high' })] });
    const fixture = TestBed.createComponent(Host);
    return { fixture, loader: TestbedHarnessEnvironment.loader(fixture) };
  }

  it('finds themed selects by their field or standalone label', async () => {
    const { loader } = await setup();
    const selects = await loader.getAllHarnesses(HySelectHarness);
    expect(await Promise.all(selects.map((select) => select.getLabel()))).toEqual([
      'Strap',
      'کشور',
      'Size',
      'Year',
      '',
      'Band width',
    ]);
    expect(await loader.getAllHarnesses(HySelectHarness.with({ label: /^Band/ }))).toHaveLength(1);
    expect(await (await loader.getHarness(HySelectHarness.with({ label: 'کشور' }))).isEmpty()).toBe(
      true,
    );
  });

  it('reads the placeholder, value text and required state', async () => {
    const { loader } = await setup();
    const strap = await loader.getHarness(HySelectHarness.with({ label: 'Strap' }));
    const size = await loader.getHarness(HySelectHarness.with({ label: 'Size' }));
    expect(await strap.getValueText()).toBe('Choose a strap');
    expect(await strap.isEmpty()).toBe(true);
    expect(await strap.isRequired()).toBe(true);
    expect(await size.getValueText()).toBe('40 mm');
    expect(await size.isEmpty()).toBe(false);
    expect(await size.isRequired()).toBe(false);
  });

  it('reports empty from the value alone, while a page loads and after it lands', async () => {
    const fixture = TestBed.createComponent(PagedHost);
    const host = fixture.componentInstance;
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const tag = await loader.getHarness(HySelectHarness.with({ label: 'Tag' }));
    const owner = await loader.getHarness(HySelectHarness.with({ label: 'Owner' }));
    const unbound = await loader.getHarness(HySelectHarness.with({ label: 'Unbound' }));
    const states = () => Promise.all([tag, owner, unbound].map((select) => select.isEmpty()));
    // The tag's option is not loaded: the template shows the value, the trigger has no label.
    // The placeholder class only describes this scenario; isEmpty() must not depend on it.
    const tagValue = (fixture.nativeElement as HTMLElement).querySelector('.hy-select__value')!;
    expect(await tag.getValueText()).toBe('Tag archived');
    expect(tagValue.classList).toContain('hy-select__placeholder');
    expect(await states()).toEqual([false, true, true]);
    for (const select of [tag, owner, unbound]) {
      // A pending page keeps the app unstable, so hold change detection while it loads.
      await manualChangeDetection(async () => {
        await select.open();
        fixture.detectChanges();
        expect(await select.isOpen()).toBe(true);
        expect(host.waiting).toHaveLength(1);
        expect(await states()).toEqual([false, true, true]);
      });
      host.waiting.splice(0).forEach((release) => release());
      expect(await select.getOptions()).toHaveLength(2);
      expect(await states()).toEqual([false, true, true]);
      await select.close();
      expect(await states()).toEqual([false, true, true]);
    }
    expect(tagValue.classList).toContain('hy-select__placeholder');
    host.tag.set(null);
    expect(await tag.isEmpty()).toBe(true);
    host.tag.set('');
    expect(await tag.isEmpty()).toBe(false);
  });

  it('marks the form field as touched on blur', async () => {
    const { fixture, loader } = await setup();
    const strap = await loader.getHarness(HySelectHarness.with({ label: 'Strap' }));
    await strap.focus();
    expect(await strap.isFocused()).toBe(true);
    await strap.blur();
    expect(fixture.componentInstance.f.strap().touched()).toBe(true);
  });

  it('selects an option and writes it to the form', async () => {
    const { fixture, loader } = await setup();
    const strap = await loader.getHarness(HySelectHarness.with({ label: 'Strap' }));
    await strap.clickOptions({ text: 'Steel' });
    expect(fixture.componentInstance.model().strap).toBe('steel');
    expect(await strap.isOpen()).toBe(false);
    expect(await strap.getValueText()).toBe('Steel');
  });

  it('lists only the options of its own open dropdown', async () => {
    const { loader } = await setup();
    const strap = await loader.getHarness(HySelectHarness.with({ label: 'Strap' }));
    const size = await loader.getHarness(HySelectHarness.with({ label: 'Size' }));
    await expect(strap.getOptions()).rejects.toThrow(/open the select/);
    await strap.open();
    await size.open();
    expect(await strap.isOpen()).toBe(false);
    const options = await size.getOptions();
    expect(await Promise.all(options.map((option) => option.getText()))).toEqual([
      '38 mm',
      '40 mm',
    ]);
    expect(await (await size.getOptions({ isSelected: true }))[0]!.getText()).toBe('40 mm');
  });

  it('reports disabled options and leaves the value alone when one is clicked', async () => {
    const { fixture, loader } = await setup();
    const strap = await loader.getHarness(HySelectHarness.with({ label: 'Strap' }));
    await strap.open();
    const [rubber] = await strap.getOptions({ disabled: true });
    expect(await rubber!.getText()).toBe('Rubber');
    await rubber!.click();
    expect(fixture.componentInstance.model().strap).toBeNull();
    expect(await strap.isOpen()).toBe(true);
  });

  it('closes with Escape and keeps focus on the trigger', async () => {
    const { loader } = await setup();
    const strap = await loader.getHarness(HySelectHarness.with({ label: 'Strap' }));
    await strap.open();
    await strap.close();
    expect(await strap.isOpen()).toBe(false);
    expect(await strap.isFocused()).toBe(true);
  });

  it('filters by disabled state', async () => {
    const { fixture, loader } = await setup();
    fixture.componentInstance.countryDisabled.set(true);
    const disabled = await loader.getAllHarnesses(HySelectHarness.with({ disabled: true }));
    expect(disabled.length).toBe(1);
    expect(await disabled[0]!.getLabel()).toBe('کشور');
    await expect(disabled[0]!.clickOptions()).rejects.toThrow(/disabled/);
  });

  it('stops driving a select that switches to the native picker', async () => {
    const { loader } = await setup();
    const size = await loader.getHarness(HySelectHarness.with({ label: 'Size' }));
    TestBed.inject(HyFidelity).setTier('low');
    await expect(size.getValueText()).rejects.toThrow(/native picker/);
    expect((await loader.getAllHarnesses(HySelectHarness)).length).toBe(5);
  });

  it('finds only the rendered options of a virtualized select', async () => {
    const { loader } = await setup();
    const year = await loader.getHarness(HySelectHarness.with({ label: 'Year' }));
    await year.open();
    const options = await year.getOptions();
    expect(options.length).toBeGreaterThan(0);
    expect(options.length).toBeLessThan(100);
    await year.clickOptions({ text: '1992' });
    expect(await year.getValueText()).toBe('1992');
  });

  it('fails clearly when no option matches', async () => {
    const { loader } = await setup();
    const strap = await loader.getHarness(HySelectHarness.with({ label: 'Strap' }));
    await expect(strap.clickOptions({ text: 'Gold' })).rejects.toThrow(/Gold/);
  });
});

import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { FormField, form, required } from '@angular/forms/signals';
import { HY_TEXT_FIELD } from '@hyalo/angular/field';
import { HySelect } from '@hyalo/angular/select';
import { HySelectHarness } from '@hyalo/angular/select/testing';

// What an app's own test looks like with the published package and no zone.js.
@Component({
  imports: [HY_TEXT_FIELD, HySelect, FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <hy-field label="Strap">
      <hy-select [options]="straps" [formField]="f.strap" />
    </hy-field>
    <hy-field label="Owner">
      <hy-select [options]="owners" [(value)]="owner" placeholder="Choose an owner" />
    </hy-field>
  `,
})
class Checkout {
  readonly model = signal<{ strap: string | null }>({ strap: null });
  readonly f = form(this.model, (p) => required(p.strap));
  readonly straps = [
    { value: 'leather', label: 'Leather' },
    { value: 'steel', label: 'Steel' },
    { value: null, label: 'Reset strap' },
  ];
  readonly owner = signal<string | null>('assigned');
  readonly owners = [
    { value: 'assigned', label: 'Assigned' },
    { value: null, label: 'Unassigned' },
  ];
}

describe('packed @hyalo/angular/select/testing', () => {
  it('drives a select in a zoneless app', async () => {
    expect('Zone' in globalThis).toBe(false);
    const fixture = TestBed.createComponent(Checkout);
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const strap = await loader.getHarness(HySelectHarness.with({ label: 'Strap' }));

    await strap.clickOptions({ text: 'Steel' });

    expect(fixture.componentInstance.model().strap).toBe('steel');
    expect(await strap.getValueText()).toBe('Steel');
    await strap.open();
    const [reset] = await strap.getOptions({ text: 'Reset strap', disabled: true });
    expect(reset).toBeDefined();
    await strap.close();
  });

  it('treats a labeled nullable option as reset and reports empty in the packed harness', async () => {
    const fixture = TestBed.createComponent(Checkout);
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const owner = await loader.getHarness(HySelectHarness.with({ label: 'Owner' }));

    expect(await owner.isEmpty()).toBe(false);
    await owner.clickOptions({ text: 'Unassigned' });
    expect(fixture.componentInstance.owner()).toBeNull();
    expect(await owner.isEmpty()).toBe(true);
    expect(await owner.getValueText()).toBe('Choose an owner');
  });
});

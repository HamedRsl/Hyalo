import { TestBed } from '@angular/core/testing';
import { HyPagination } from './pagination';
import { expectNoAxeViolations } from '../src/testing/axe';
describe('HyPagination', () => {
  it.each(['', 'bad_tag'])('falls back to English for invalid locale "%s"', async (locale) => {
    const fixture = TestBed.createComponent(HyPagination);
    fixture.componentRef.setInput('total', 100);
    fixture.componentRef.setInput('pageSizes', [10, 20]);
    fixture.componentRef.setInput('locale', locale);
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[aria-current]')?.textContent?.trim()).toBe('1');
    const select = element.querySelector('hy-select')!;
    const native = select.querySelector('select')!;
    const trigger = select.querySelector('button[role="combobox"]')!;
    const label = native.hidden ? trigger.textContent : native.selectedOptions.item(0)?.textContent;
    expect(label?.trim()).toBe('10');
  });

  it('accepts localized page jumps, keeps page bounds, and ignores invalid text', async () => {
    const fixture = TestBed.createComponent(HyPagination);
    fixture.componentRef.setInput('total', 250);
    fixture.componentRef.setInput('showJump', true);
    await fixture.whenStable();

    const field = fixture.nativeElement.querySelector(
      'input[inputmode="numeric"]',
    ) as HTMLInputElement;
    const jump = (value: string) => {
      field.value = value;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    };
    jump('۱۲');
    expect(fixture.componentInstance.current()).toBe(12);
    jump('١٥');
    expect(fixture.componentInstance.current()).toBe(15);
    jump('99');
    expect(fixture.componentInstance.current()).toBe(25);
    expect(field.value).toBe('25');
    jump('۱۲x');
    expect(fixture.componentInstance.current()).toBe(25);
    expect(field.value).toBe('25');
  });
  it('bounds unsafe counts without an unbounded numeric loop', async () => {
    const fixture = TestBed.createComponent(HyPagination);
    fixture.componentRef.setInput('total', Number.MAX_VALUE);
    fixture.componentRef.setInput('pageSize', 1);
    fixture.componentRef.setInput('page', Number.MAX_VALUE);
    await fixture.whenStable();
    expect(fixture.componentInstance.current()).toBe(Number.MAX_SAFE_INTEGER);
    expect(fixture.componentInstance.pages().length).toBeLessThanOrEqual(7);
  });
  it('normalizes fractional and invalid sibling windows, keeping the active integer page', async () => {
    const f = TestBed.createComponent(HyPagination);
    f.componentRef.setInput('total', 1000);
    f.componentRef.setInput('page', 10);
    f.componentRef.setInput('siblingCount', 1.5);
    await f.whenStable();
    const pages = () =>
      f.componentInstance
        .pages()
        .filter((page) => page !== null)
        .map((page) => page.value);
    expect(pages()).toEqual([1, 9, 10, 11, 100]);
    expect(f.nativeElement.querySelector('[aria-current]')?.textContent?.trim()).toBe('10');
    f.componentRef.setInput('siblingCount', NaN);
    await f.whenStable();
    expect(pages()).toEqual([1, 10, 100]);
    f.componentRef.setInput('siblingCount', Infinity);
    await f.whenStable();
    expect(pages()).toHaveLength(100);
    f.componentRef.setInput('total', Number.MAX_VALUE);
    f.componentRef.setInput('siblingCount', Number.MAX_VALUE);
    await f.whenStable();
    expect(pages().length).toBeLessThanOrEqual(203);
    expect(pages()).toContain(10);
  });

  it('reports an empty finite range when remote totals are invalid', async () => {
    const f = TestBed.createComponent(HyPagination);
    f.componentRef.setInput('total', Infinity);
    await f.whenStable();
    expect(f.componentInstance.report()).toMatchObject({
      total: 0,
      first: 0,
      last: 0,
      pageCount: 1,
    });
    f.componentRef.setInput('total', NaN);
    await f.whenStable();
    expect(f.componentInstance.report()).toMatchObject({ total: 0, first: 0, last: 0 });
  });
  it('bounds navigation and publishes the active page', async () => {
    const fixture = TestBed.createComponent(HyPagination);
    fixture.componentRef.setInput('total', 248);
    await fixture.whenStable();
    const buttons = fixture.nativeElement.querySelectorAll(
      'button',
    ) as NodeListOf<HTMLButtonElement>;
    expect(buttons[0]!.disabled).toBe(true);
    buttons[buttons.length - 1]!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.page()).toBe(2);
    expect(fixture.nativeElement.querySelector('[aria-current]').textContent.trim()).toBe('2');
    fixture.componentInstance.go(999);
    await fixture.whenStable();
    expect(fixture.componentInstance.current()).toBe(25);
    fixture.componentRef.setInput('total', 0);
    fixture.componentRef.setInput('pageSize', NaN);
    await fixture.whenStable();
    expect(fixture.componentInstance.current()).toBe(1);
    await expectNoAxeViolations(fixture.nativeElement);
  });
  it('localizes digits and limits the visible page window', async () => {
    const fixture = TestBed.createComponent(HyPagination);
    fixture.componentRef.setInput('total', 100000);
    fixture.componentRef.setInput('page', 400);
    fixture.componentRef.setInput('locale', 'fa');
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[aria-current]').textContent.trim()).toBe(
      new Intl.NumberFormat('fa').format(400),
    );
    expect(fixture.nativeElement.querySelectorAll('button').length).toBeLessThanOrEqual(7);
  });
});

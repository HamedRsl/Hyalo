import { TestBed } from '@angular/core/testing';
import { provideHyalo } from '@hyalo/angular/core';
import { HyTree } from './tree';
describe('HyTree', () => {
  it('uses descendant checks independently of search without counting excluded nodes', async () => {
    const f = TestBed.createComponent(HyTree);
    f.componentRef.setInput('nodes', [
      {
        key: 'root',
        label: 'Root',
        children: [
          {
            key: 'hidden',
            label: 'Hidden',
            hidden: true,
            children: [{ key: 'excluded', label: 'Excluded' }],
          },
          {
            key: 'disabled',
            label: 'Disabled',
            disabled: true,
            children: [{ key: 'grandchild', label: 'Grandchild' }],
          },
          { key: 'uncheckable', label: 'Uncheckable', checkable: false },
        ],
      },
    ]);
    f.componentRef.setInput('filter', 'Root');
    f.componentRef.setInput('selectionMode', 'checkbox');
    f.componentRef.setInput('checkedKeys', ['grandchild']);
    await f.whenStable();
    const el = f.nativeElement as HTMLElement;
    expect(el.querySelector('[role="treeitem"]')?.getAttribute('aria-checked')).toBe('mixed');
    f.componentRef.setInput('checkedKeys', ['disabled', 'excluded', 'uncheckable']);
    await f.whenStable();
    expect(el.querySelector('[role="treeitem"]')?.getAttribute('aria-checked')).toBe('false');
  });

  it.each([
    ['ltr', 'ArrowRight', 'ArrowLeft'],
    ['rtl', 'ArrowLeft', 'ArrowRight'],
  ])(
    'indents and outdents nodes with horizontal shortcuts in %s',
    async (direction, indent, outdent) => {
      const fixture = TestBed.createComponent(HyTree);
      fixture.componentRef.setInput('nodes', [
        { key: 'a', label: 'A', children: [{ key: 'nested', label: 'Nested' }] },
        { key: 'b', label: 'B' },
      ]);
      fixture.componentRef.setInput('expandedKeys', ['a']);
      fixture.componentRef.setInput('draggable', true);
      const element = fixture.nativeElement as HTMLElement;
      element.style.direction = direction;
      const moved = vi.fn();
      fixture.componentInstance.moveRequested.subscribe(moved);
      await fixture.whenStable();

      const press = (label: string, key: string) => {
        const item = [...element.querySelectorAll('[role="treeitem"]')].find(
          (node) => node.textContent?.trim() === label,
        )!;
        item.dispatchEvent(
          new KeyboardEvent('keydown', { key, altKey: true, bubbles: true, cancelable: true }),
        );
      };
      press('B', indent);
      expect(moved).toHaveBeenLastCalledWith({ key: 'b', parent: 'a', index: 1 });
      press('Nested', outdent);
      expect(moved).toHaveBeenLastCalledWith({ key: 'nested', parent: null, index: 1 });
    },
  );
  it('selects checkable rather than selectable nodes in checkbox select-all', async () => {
    const f = TestBed.createComponent(HyTree);
    f.componentRef.setInput('nodes', [
      { key: 'a', label: 'A', selectable: false },
      { key: 'b', label: 'B', checkable: false },
    ]);
    f.componentRef.setInput('selectionMode', 'checkbox');
    await f.whenStable();
    f.componentInstance.selectAll();
    expect(f.componentInstance.checkedKeys()).toEqual(['a']);
  });
  it('ignores lazy children after collapse or destruction', async () => {
    const f = TestBed.createComponent(HyTree);
    let complete: (nodes: readonly { key: string; label: string }[]) => void = () => undefined;
    let aborted = false;
    f.componentRef.setInput('nodes', [{ key: 'root', label: 'Root', leaf: false }]);
    f.componentRef.setInput('loadChildren', (_node: unknown, signal: AbortSignal) => {
      signal.addEventListener('abort', () => (aborted = true));
      return new Promise((resolve) => (complete = resolve));
    });
    await f.whenStable();
    f.componentInstance.toggle('root', true);
    f.componentInstance.toggle('root', false);
    complete([{ key: 'late', label: 'Late' }]);
    await Promise.resolve();
    expect(aborted).toBe(true);
    expect(f.componentInstance.resolved()[0]?.children).toBeUndefined();
    f.destroy();
  });
  it('uses Persian text for the fa locale, including load failures', async () => {
    const f = TestBed.createComponent(HyTree);
    f.componentRef.setInput('locale', 'fa');
    f.componentRef.setInput('nodes', [{ key: 'root', label: 'پوشه', leaf: false }]);
    f.componentRef.setInput('loadChildren', () => Promise.reject(new Error('offline')));
    f.componentRef.setInput('labels', { retry: 'دوباره' });
    await f.whenStable();
    const element = f.nativeElement as HTMLElement;
    expect(element.querySelector('ul')!.getAttribute('aria-label')).toBe('درخت');
    expect(element.querySelector('[aria-label="باز کردن پوشه"]')).not.toBeNull();
    await f.componentInstance.load('root');
    await f.whenStable();
    const error = element.querySelector('.error')!;
    expect(error.textContent).toContain('پوشه بارگیری نشد');
    expect(error.querySelector('button')!.textContent).toBe('دوباره');
  });
  it('filters without throwing for a blank configured locale', async () => {
    TestBed.configureTestingModule({ providers: [provideHyalo({ locale: '' })] });
    const f = TestBed.createComponent(HyTree);
    f.componentRef.setInput('nodes', [{ key: 'a', label: 'Alpha' }]);
    f.componentRef.setInput('filter', 'zzz');
    await f.whenStable();
    expect((f.nativeElement as HTMLElement).textContent).toContain('No matching items');
  });
  it('keeps explicit labels under the fa locale and survives a blank locale input', async () => {
    const f = TestBed.createComponent(HyTree);
    f.componentRef.setInput('locale', '');
    f.componentRef.setInput('nodes', [
      { key: 'a', label: 'Alpha', children: [{ key: 'b', label: 'Beta' }] },
    ]);
    f.componentRef.setInput('expandedKeys', ['a']);
    f.componentRef.setInput('filter', 'alp');
    await f.whenStable();
    const element = f.nativeElement as HTMLElement;
    expect(element.querySelector('[aria-label="Collapse Alpha"]')).not.toBeNull();
    f.componentRef.setInput('locale', 'fa');
    f.componentRef.setInput('label', 'پرونده‌ها');
    f.componentRef.setInput('emptyLabel', 'چیزی نیست');
    f.componentRef.setInput('filter', 'zzz');
    f.componentRef.setInput('loading', true);
    await f.whenStable();
    expect(element.querySelector('ul')!.getAttribute('aria-label')).toBe('پرونده‌ها');
    expect(element.querySelector('[role="status"]')!.textContent).toBe('در حال بارگیری درخت');
    f.componentRef.setInput('loading', false);
    await f.whenStable();
    expect(element.querySelector('[role="status"]')!.textContent).toBe('چیزی نیست');
  });
});

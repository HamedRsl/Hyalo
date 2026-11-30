
import {provideHyalo} from '@hyalo/angular/core';
import {TestBed} from '@angular/core/testing';
import {HyKanban,moveHyKanbanCard} from './kanban';
const columns=[{id:'todo',label:'Todo',cards:[{id:'a',label:'A'},{id:'b',label:'B'}]},{id:'done',label:'Done',limit:1,cards:[]}];
describe('Kanban moves',()=>{
 it('moves immutable cards and enforces WIP, disabled, and index constraints',()=>{const next=moveHyKanbanCard(columns,'a','done',0)!;expect(next[1]?.cards[0]?.id).toBe('a');expect(columns[0]?.cards).toHaveLength(2);expect(moveHyKanbanCard(next,'b','done',1)).toBeNull();expect(moveHyKanbanCard(columns,'a','done',3)).toBeNull();});
 it('does not commit an approval against a replaced board or cancelled request',async()=>{const f=TestBed.createComponent(HyKanban);f.componentRef.setInput('columns',columns);let complete:(value:boolean)=>void=()=>undefined;f.componentRef.setInput('canMove',()=>new Promise<boolean>(resolve=>complete=resolve));await f.whenStable();const pending=f.componentInstance.moveCard('a','done',0);expect(f.componentInstance.pending()).toBe(true);f.componentInstance.cancelMove();complete(true);expect(await pending).toBe(false);expect(f.componentInstance.columns()).toBe(columns);});
 it('applies asynchronous vetoes equally to imperative moves',async()=>{const f=TestBed.createComponent(HyKanban);f.componentRef.setInput('columns',columns);f.componentRef.setInput('canMove',()=>Promise.resolve(false));await f.whenStable();expect(await f.componentInstance.moveCard('a','done')).toBe(false);expect(f.componentInstance.columns()).toBe(columns);});
});

describe('Kanban localization', () => {
 const board = [{ id: 'todo', label: 'Todo', cards: [{ id: 'a', label: 'A' }] }, { id: 'done', label: 'Done', cards: [] }];
 const labelsOf = (root: HTMLElement) => [...root.querySelectorAll('[aria-label]')].map((element) => element.getAttribute('aria-label'));

 it('keeps the English text by default', async () => {
  const f = TestBed.createComponent(HyKanban);
  f.componentRef.setInput('columns', board);
  f.componentRef.setInput('error', 'Failed');
  await f.whenStable();
  const root = f.nativeElement as HTMLElement;
  expect(labelsOf(root)).toEqual(expect.arrayContaining(['Kanban board', 'Drag A', 'Move A earlier', 'Move A later']));
  expect(root.querySelector('[role="alert"] button')?.textContent).toBe('Retry');
  expect([...root.querySelectorAll('[title]')].map((element) => element.getAttribute('title'))).toEqual(['Drag to move', 'Move earlier', 'Move later']);
  expect(root.querySelector('hy-button-group')?.getAttribute('aria-label') ?? root.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe('Reorder card');
  expect(root.querySelector('hy-select .hy-select__value')?.textContent?.trim()).toBe('Move to column');
  expect(root.querySelector('.message:not(header .message)')?.textContent).toBe('No cards');
  expect(await f.componentInstance.moveCard('a', 'done', 0, undefined, 'keyboard')).toBe(true);
  await f.whenStable();
  expect(root.querySelector('[aria-live]')?.textContent).toBe('A moved to Done, position 1');
 });

 it('uses Persian text for the fa locale and keeps explicit text', async () => {
  TestBed.configureTestingModule({ providers: [provideHyalo({ locale: 'fa' })] });
  const f = TestBed.createComponent(HyKanban);
  f.componentRef.setInput('columns', board);
  f.componentRef.setInput('loading', true);
  f.componentRef.setInput('labels', { reorder: 'جابه‌جایی' });
  await f.whenStable();
  const root = f.nativeElement as HTMLElement;
  expect(labelsOf(root)).toEqual(expect.arrayContaining(['تختهٔ کانبان', 'کشیدن A', 'انتقال A به بالا', 'جابه‌جایی']));
  expect(root.querySelector('[role="status"]')?.textContent).toBe('در حال بارگیری تخته');
  expect(root.textContent).toContain('کارتی وجود ندارد');
  expect(labelsOf(root)).toEqual(expect.arrayContaining(['انتقال A به پایین']));
  expect([...root.querySelectorAll('[title]')].map((element) => element.getAttribute('title'))).toEqual(['برای جابه‌جایی بکشید', 'انتقال به بالا', 'انتقال به پایین']);
  expect(root.querySelector('hy-select .hy-select__value')?.textContent?.trim()).toBe('انتقال به ستون');
  f.componentRef.setInput('loading', false);
  f.componentRef.setInput('label', 'کارهای تیم');
  await f.componentInstance.moveCard('a', 'done', 0);
  await f.whenStable();
  expect(root.querySelector('section')?.getAttribute('aria-label')).toBe('کارهای تیم');
  expect(root.querySelector('[aria-live]')?.textContent).toBe('A به Done رفت، جایگاه ۱');
 });

 it.each(['', 'not a locale!'])('falls back to English and keeps filtering for the locale %j', async (locale) => {
  TestBed.configureTestingModule({ providers: [provideHyalo({ locale })] });
  const f = TestBed.createComponent(HyKanban);
  f.componentRef.setInput('columns', [{ id: 'todo', label: 'Todo', cards: [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta' }] }]);
  f.componentRef.setInput('filter', 'alp');
  f.componentRef.setInput('locale', locale);
  await f.whenStable();
  const root = f.nativeElement as HTMLElement;
  expect([...root.querySelectorAll('.card-title')].map((title) => title.textContent)).toEqual(['Alpha']);
  expect(root.querySelector('section')?.getAttribute('aria-label')).toBe('Kanban board');
 });
});

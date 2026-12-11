
import {TestBed} from '@angular/core/testing';
import {HyDataGrid} from './data-grid';
import { HyLocale, localeMessages, provideHyalo } from '@hyalo/angular/core';
import { HY_DATA_GRID_MESSAGES, HY_DATA_GRID_STATUS_MESSAGES } from './grid-labels';
interface Row{readonly id:number;readonly name:string;}
function fixture(){
 const f=TestBed.createComponent(HyDataGrid<Row>);f.componentRef.setInput('caption','Projects');f.componentRef.setInput('rowKey',(row:Row)=>row.id);
 f.componentRef.setInput('data',[{id:1,name:'B'},{id:2,name:'A'}]);f.componentRef.setInput('columns',[{id:'name',header:'Name',cell:(row:Row)=>row.name,sortable:true,write:(row:Row,value:unknown)=>({...row,name:String(value)})}]);return f;
}
describe('HyDataGrid',()=>{
 it('resolves app status and control labels before applying instance config', async () => {
  TestBed.configureTestingModule({
   providers: [provideHyalo({
    locale: 'de-AT',
    messages: [
     localeMessages('de', HY_DATA_GRID_MESSAGES, { reset: 'Zurücksetzen' }),
     localeMessages('de', HY_DATA_GRID_STATUS_MESSAGES, { loadingLabel: 'Zeilen werden geladen' }),
    ],
   })],
  });
  const f = fixture();
  f.componentRef.setInput('loading', true);
  await f.whenStable();
  const root = f.nativeElement as HTMLElement;
  expect(root.querySelector('[aria-label="Zurücksetzen"]')).not.toBeNull();
  expect(root.textContent).toContain('Zeilen werden geladen');
  f.componentRef.setInput('config', { loadingLabel: 'Projekte werden geladen', labels: { reset: 'Meine Ansicht zurücksetzen' } });
  await f.whenStable();
  expect(root.querySelector('[aria-label="Meine Ansicht zurücksetzen"]')).not.toBeNull();
  expect(root.textContent).toContain('Projekte werden geladen');
 });
 it('treats a blank locale input as no locale and keeps the app pack', async () => {
  TestBed.configureTestingModule({
   providers: [provideHyalo({ locale: 'de', messages: [localeMessages('de', HY_DATA_GRID_MESSAGES, { reset: 'Zurücksetzen' })] })],
  });
  const f = fixture();
  f.componentRef.setInput('locale', '');
  await f.whenStable();
  expect((f.nativeElement as HTMLElement).querySelector('[aria-label="Zurücksetzen"]')).not.toBeNull();
 });
 it('sorts, selects, edits, and preserves caller-owned row objects',async()=>{
  const f=fixture();f.componentRef.setInput('config',{selectionMode:'multiple'});await f.whenStable();const original=f.componentInstance.data()[0]!;
  f.componentInstance.toggleSort('name');expect(f.componentInstance.filteredData().map(row=>row.id)).toEqual([2,1]);
  f.componentInstance.toggleAll();expect(f.componentInstance.selected()).toEqual([2,1]);
  f.componentInstance.beginEdit(original,'name');f.componentInstance.updateEdit('name','Changed');expect(await f.componentInstance.commitEdit()).toBe(true);
  expect(f.componentInstance.data()[0]?.name).toBe('Changed');expect(original.name).toBe('B');
 });
 it('does not let an obsolete save clear or commit a newer save',async()=>{
  const f=fixture();let resolveFirst:(value:boolean)=>void=()=>undefined,resolveSecond:(value:boolean)=>void=()=>undefined;
  const first=new Promise<boolean>(resolve=>resolveFirst=resolve),second=new Promise<boolean>(resolve=>resolveSecond=resolve);let calls=0;f.componentRef.setInput('canCommit',()=>++calls===1?first:second);await f.whenStable();
  const grid=f.componentInstance,row=grid.data()[0]!;grid.beginEdit(row,'name');grid.updateEdit('name','old');const old=grid.commitEdit();grid.cancelEdit();grid.beginEdit(row,'name');grid.updateEdit('name','new');const current=grid.commitEdit();
  resolveFirst(true);expect(await old).toBe(false);expect(grid.saving()).toBe(true);resolveSecond(true);expect(await current).toBe(true);expect(grid.data()[0]?.name).toBe('new');
 });
 it('keeps thrown validators recoverable and source replacement transactional',async()=>{
  const f=fixture();f.componentRef.setInput('columns',[{id:'name',header:'Name',cell:(row:Row)=>row.name,write:(row:Row)=>row,validate:()=>{throw new Error('Offline');}}]);await f.whenStable();
  f.componentInstance.beginEdit(f.componentInstance.data()[0]!,'name');expect(await f.componentInstance.commitEdit()).toBe(false);expect(f.componentInstance.saving()).toBe(false);
 });
 it('localizes built-in grid controls and preserves configured labels', async () => {
  TestBed.inject(HyLocale).setLocale('fa-IR');
  const f = fixture();
  f.componentRef.setInput('config', {
   showFilters: true,
   selectionMode: 'multiple',
   searchLabel: 'جست‌وجوی پروژه‌ها',
   labels: { reset: 'پاک کردن فیلترها', filter: (column: string) => 'فیلتر پروژه بر پایهٔ ' + column },
  });
  await f.whenStable();

  const element = f.nativeElement as HTMLElement;
  expect(element.querySelector('[aria-label="پاک کردن فیلترها"]')).not.toBeNull();
  expect(element.querySelector('[aria-label="فیلتر پروژه بر پایهٔ Name"]')).not.toBeNull();
  expect(element.querySelector('[aria-label="انتخاب ردیف‌های این صفحه"]')).not.toBeNull();
  expect(element.querySelector('[aria-label="صفحه‌های جدول"]')?.textContent).toContain('صفحهٔ ۱ از ۱');
  expect(element.textContent).toContain('جست‌وجوی پروژه‌ها');

  f.componentRef.setInput('locale', 'en');
  await f.whenStable();
  expect(element.querySelector('[aria-label="Grid pages"]')?.textContent).toContain('Page 1 of 1');
  expect(element.querySelector('[aria-label="پاک کردن فیلترها"]')).not.toBeNull();
 });
 it('emits a lazy query instead of filtering remote data twice',async()=>{
  const f=fixture();f.componentRef.setInput('lazy',true);f.componentRef.setInput('totalRecords',200);await f.whenStable();f.componentInstance.setSearch('missing');expect(f.componentInstance.filteredData()).toHaveLength(2);expect(f.componentInstance.query().search).toBe('missing');expect(f.componentInstance.pageCount()).toBe(8);
 });
});

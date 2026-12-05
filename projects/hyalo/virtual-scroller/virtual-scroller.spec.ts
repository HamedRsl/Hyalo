
import {Component} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {provideHyalo} from '@hyalo/angular/core';
import {HyVirtualScroller} from './virtual-scroller';
@Component({imports:[HyVirtualScroller],template:'<ng-template #item let-item><span>{{item.label}}</span></ng-template><hy-virtual-scroller [items]="items" [itemTemplate]="item" [itemLabel]="label" [trackBy]="key" label="Activity" />'})
class Host{readonly items=Array.from({length:10000},(_,id)=>({id,label:'Activity '+id}));readonly label=(item:{label:string}):string=>item.label;readonly key=(item:{id:number}):number=>item.id;}
describe('HyVirtualScroller',()=>{
 it('does not create one DOM element per source item',async()=>{const f=TestBed.createComponent(Host);await f.whenStable();expect(f.nativeElement.querySelectorAll('[role="listitem"]').length).toBeLessThan(100);expect(f.nativeElement.querySelector('[role="list"]').getAttribute('aria-label')).toBe('Activity');});

 it('uses Persian text for the fa locale and keeps explicit labels', async () => {
  const f = TestBed.createComponent(HyVirtualScroller<{ id: number; label: string }>);
  f.componentRef.setInput('items', []);
  f.componentRef.setInput('itemTemplate', null as never);
  f.componentRef.setInput('itemLabel', (item: { label: string }) => item.label);
  f.componentRef.setInput('trackBy', (item: { id: number }) => item.id);
  f.componentRef.setInput('locale', 'fa');
  f.componentRef.setInput('loading', true);
  await f.whenStable();
  const element = f.nativeElement as HTMLElement;
  expect(element.querySelector('[role="list"]')!.getAttribute('aria-label')).toBe('فهرست قابل پیمایش');
  expect(element.querySelector('[role="status"]')!.textContent).toBe('در حال بارگیری موارد');
  f.componentRef.setInput('loadingLabel', 'صبر کنید');
  await f.whenStable();
  expect(element.querySelector('[role="status"]')!.textContent).toBe('صبر کنید');
  f.componentRef.setInput('loading', false);
  f.componentRef.setInput('error', 'خطا');
  f.componentRef.setInput('labels', { retry: 'دوباره' });
  await f.whenStable();
  expect(element.querySelector('button')!.textContent).toBe('دوباره');
  f.componentRef.setInput('error', '');
  f.componentRef.setInput('emptyLabel', 'هنوز چیزی نیست');
  await f.whenStable();
  expect(element.querySelector('[role="status"]')!.textContent).toBe('هنوز چیزی نیست');
 });
 it('falls back to English for a blank configured locale', async () => {
  TestBed.configureTestingModule({ providers: [provideHyalo({ locale: '' })] });
  const f = TestBed.createComponent(HyVirtualScroller<{ id: number; label: string }>);
  f.componentRef.setInput('items', []);
  f.componentRef.setInput('itemTemplate', null as never);
  f.componentRef.setInput('itemLabel', (item: { label: string }) => item.label);
  f.componentRef.setInput('trackBy', (item: { id: number }) => item.id);
  await f.whenStable();
  expect((f.nativeElement as HTMLElement).querySelector('[role="status"]')!.textContent).toBe('No items');
 });
});

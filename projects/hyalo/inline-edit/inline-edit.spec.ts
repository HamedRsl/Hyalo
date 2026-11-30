import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HyInlineEdit } from './public-api';

@Component({
  imports: [HyInlineEdit],
  template: '<hy-inline-edit [(editing)]="editing" [(value)]="value" />',
})
class EditingHost {
  readonly editing = signal(false);
  readonly value = signal('Original');
}

describe('HyInlineEdit', () => {
  it('emits rendered editor lifecycle and cancellation without saving', async () => {
    const fixture = TestBed.createComponent(HyInlineEdit);
    await fixture.whenStable();
    const opened = vi.fn(() => expect(fixture.nativeElement.querySelector('input')).not.toBeNull());
    const closed = vi.fn(() => expect(fixture.nativeElement.querySelector('input')).toBeNull());
    fixture.componentInstance.opened.subscribe(opened);
    fixture.componentInstance.closed.subscribe(closed);
    fixture.componentInstance.editing.set(true);
    expect(opened).not.toHaveBeenCalled();
    await fixture.whenStable();
    expect(opened).toHaveBeenCalledOnce();
    fixture.componentInstance.editing.set(false);
    expect(closed).not.toHaveBeenCalled();
    await fixture.whenStable();
    expect(closed).toHaveBeenCalledOnce();
  });
  it('opens and closes from its editing binding without committing a draft (API-136)', async () => {
    const fixture = TestBed.createComponent(EditingHost);
    const host = fixture.nativeElement as HTMLElement;
    const state = fixture.componentInstance;
    await fixture.whenStable();

    state.value.set('Current');
    state.editing.set(true);
    await fixture.whenStable();
    const editor = host.querySelector<HTMLInputElement>('input')!;
    expect(editor.value).toBe('Current');
    editor.value = 'Unsaved';
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    state.editing.set(false);
    await fixture.whenStable();
    expect(host.querySelector('input')).toBeNull();
    expect(state.value()).toBe('Current');

    host.querySelector('button')!.click();
    await fixture.whenStable();
    expect(state.editing()).toBe(true);
    expect(host.querySelector<HTMLInputElement>('input')!.value).toBe('Current');
    expect(document.activeElement).toBe(host.querySelector('input'));
  });

  it('uses Persian text for the fa locale and lets labels replace it', async () => {
    const fixture = TestBed.createComponent(HyInlineEdit);
    fixture.componentRef.setInput('locale', 'fa');
    fixture.componentRef.setInput('labels', { save: 'ثبت' });
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const open = element.querySelector('button')!;
    expect(open.getAttribute('aria-label')).toBe('ویرایش متن');
    expect(open.textContent!.trim()).toBe('افزودن متن');
    fixture.componentInstance.editing.set(true);
    await fixture.whenStable();
    const buttons = [...element.querySelectorAll('button')].map((button) => button.textContent!.trim());
    expect(buttons).toEqual(['ثبت', 'لغو']);
  });

  it('shows the required error in Persian and keeps a custom validator message first', async () => {
    const fixture = TestBed.createComponent(HyInlineEdit);
    fixture.componentRef.setInput('locale', 'fa');
    fixture.componentRef.setInput('required', true);
    fixture.componentInstance.editing.set(true);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const save = () => [...element.querySelectorAll('button')].find((b) => b.textContent!.trim() === 'ذخیره')!.click();
    save();
    await fixture.whenStable();
    expect(element.querySelector('[role=alert]')!.textContent).toBe('یک مقدار وارد کنید.');
    fixture.componentRef.setInput('validate', () => 'نام لازم است');
    save();
    await fixture.whenStable();
    expect(element.querySelector('[role=alert]')!.textContent).toBe('نام لازم است');
  });
});

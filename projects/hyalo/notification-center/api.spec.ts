import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HyNotificationCenter } from './notification-center';
import { expectNoAxeViolations } from '../src/testing/axe';
@Component({
  imports: [HyNotificationCenter],
  template: `
    <hy-notification-center
      #center
      [notifications]="items()"
      [itemTemplate]="item"
      (dismissed)="remove($event)"
    />
    <ng-template #item let-note
      ><button type="button" (click)="center.request(note.id, 'dismiss')">
        {{ note.title }}
      </button></ng-template
    >
  `,
})
class TemplateHost {
  readonly center = viewChild.required(HyNotificationCenter);
  readonly items = signal([
    { id: 'a', title: 'First' },
    { id: 'b', title: 'Second' },
  ]);
  remove(id: string): void {
    this.items.update((items) => items.filter((item) => item.id !== id));
  }
}
@Component({
  imports: [HyNotificationCenter],
  template: `<hy-notification-center
      [notifications]="items()"
      (markAllRead)="requests = requests + 1"
      (cleared)="requests = requests + 1"
    /><button type="button" id="outside">Outside</button>`,
})
class BulkHost {
  requests = 0;
  readonly items = signal([
    { id: 'a', title: 'First', read: false },
    { id: 'b', title: 'Second', read: false },
  ]);
}
describe('notification bulk actions', () => {
  const setup = async (index: number) => {
    const f = TestBed.createComponent(BulkHost);
    await f.whenStable();
    const root = f.nativeElement as HTMLElement;
    const button = root.querySelectorAll<HTMLButtonElement>('footer button')[index]!;
    const status = root.querySelector('[role="status"]')!;
    button.focus();
    button.click();
    await f.whenStable();
    return { f, root, button, status };
  };
  const readAll = (f: { componentInstance: BulkHost }) =>
    f.componentInstance.items.update((items) => items.map((item) => ({ ...item, read: true })));

  it('keeps focus in the panel and announces when the host marks all as read', async () => {
    const { f, root, button, status } = await setup(0);
    expect(f.componentInstance.requests).toBe(1);
    // The host has not answered yet, so nothing moves and nothing is claimed.
    expect(document.activeElement).toBe(button);
    expect(status.textContent).toBe('');
    readAll(f);
    await f.whenStable();
    expect(document.activeElement).toBe(root.querySelector('h2'));
    expect(status.textContent).toBe('Unread: 0');
    f.componentInstance.items.update((items) => [
      { id: 'c', title: 'Third', read: false },
      ...items,
    ]);
    await f.whenStable();
    expect(status.textContent).toBe('');
    await expectNoAxeViolations(f.nativeElement);
  });
  it('keeps focus in the panel and announces when the host clears the list', async () => {
    const { f, root, status } = await setup(1);
    f.componentInstance.items.set([]);
    await f.whenStable();
    expect(document.activeElement).toBe(root.querySelector('h2'));
    expect(status.textContent).toBe('No notifications');
  });
  it('leaves focus alone when the user has clicked plain content', async () => {
    const hasFocus = vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    const { f, button } = await setup(1);
    button.blur();
    f.componentInstance.items.set([]);
    await f.whenStable();
    expect(document.activeElement).toBe(document.body);
    hasFocus.mockRestore();
  });
  it.each(['', 'xx!'])('announces with the unusable locale "%s"', async (locale) => {
    const f = TestBed.createComponent(HyNotificationCenter);
    f.componentRef.setInput('locale', locale);
    f.componentRef.setInput('notifications', [
      { id: 'a', title: 'First', read: false, createdAt: '2026-11-17T09:00:00Z' },
    ]);
    await f.whenStable();
    expect(f.nativeElement.querySelector('time').textContent).toContain('2026');
    f.componentInstance.requestMarkAllRead();
    f.componentRef.setInput('notifications', [{ id: 'a', title: 'First', read: true }]);
    await f.whenStable();
    expect(f.nativeElement.querySelector('[role="status"]').textContent).toContain(': 0');
  });
  it('leaves focus alone when the user has moved on', async () => {
    const { f, root } = await setup(0);
    const outside = root.querySelector<HTMLButtonElement>('#outside')!;
    outside.focus();
    readAll(f);
    await f.whenStable();
    expect(document.activeElement).toBe(outside);
  });
});
describe('notification customization', () => {
  it('recovers focus inside a custom item template after controlled removal', async () => {
    const f = TestBed.createComponent(TemplateHost);
    await f.whenStable();
    const button = f.nativeElement.querySelector('.notification-list button') as HTMLButtonElement;
    button.focus();
    button.click();
    await f.whenStable();
    expect(document.activeElement?.textContent).toContain('Second');
    expect(f.componentInstance.items()).toHaveLength(1);
    await expectNoAxeViolations(f.nativeElement);
  });
  it('separates loading, error, empty, and pagination requests and guards bulk operations', async () => {
    const f = TestBed.createComponent(HyNotificationCenter);
    f.componentRef.setInput('notifications', []);
    f.componentRef.setInput('loading', true);
    await f.whenStable();
    expect(f.nativeElement.querySelector('hy-empty-state')).toBeNull();
    expect(f.nativeElement.querySelector('[role="status"]').textContent).toContain('Loading');
    f.componentRef.setInput('loading', false);
    f.componentRef.setInput('error', 'Offline');
    await f.whenStable();
    expect(f.nativeElement.querySelector('hy-empty-state')).toBeNull();
    expect(f.nativeElement.querySelector('[role="alert"]').textContent).toBe('Offline');
    const more = vi.fn();
    f.componentInstance.moreRequested.subscribe(more);
    f.componentRef.setInput('hasMore', true);
    f.componentRef.setInput('loadingMore', true);
    f.componentInstance.requestMore();
    expect(more).not.toHaveBeenCalled();
    f.componentRef.setInput('loadingMore', false);
    f.componentInstance.requestMore();
    expect(more).toHaveBeenCalledTimes(1);
    f.componentRef.setInput('disabled', true);
    f.componentInstance.requestMore();
    expect(more).toHaveBeenCalledTimes(1);
  });
});

import { HyLocale, localeMessages, provideHyalo } from '@hyalo/angular/core';
import { TestBed } from '@angular/core/testing';
import { Component, ElementRef, effect, signal, viewChild } from '@angular/core';
import { By } from '@angular/platform-browser';
import { describe, expect, it } from 'vitest';
import { HY_FILE_UPLOAD_MESSAGES, HyFileUpload, type HyUploader } from './file-upload';

@Component({
  imports: [HyFileUpload],
  template: `
    <hy-file-upload
      [fileTemplate]="fileView"
      [toolbarTemplate]="toolbar"
      [emptyTemplate]="empty"
      [value]="files()"
      [uploader]="uploader()"
      [labels]="labels"
    />
    <ng-template #fileView let-file let-state="state"
      ><span class="file">{{ file.name }} · {{ state.status }}</span></ng-template
    >
    <ng-template #toolbar let-files let-upload="upload">
      <button type="button" class="transfer" (click)="upload()">
        {{ files.length }} seleccionado
      </button>
    </ng-template>
    <ng-template #empty><p class="empty">Sin archivos</p></ng-template>
  `,
})
class UploadTemplateHost {
  readonly files = signal<readonly File[]>([]);
  readonly labels = {
    cancel: 'Cancelar carga',
    retry: 'Reintentar',
    status: { uploading: 'Subiendo', error: 'Error de carga', success: 'Listo' },
    progress: (file: File) => 'Progreso de ' + file.name,
  };
  readonly uploader = signal<HyUploader>(async () => undefined);
}
describe('file validation', () => {
  it('provides typed template contexts, localized progress controls and ordered lifecycle payloads', async () => {
    const fixture = TestBed.createComponent(UploadTemplateHost);
    const host = fixture.nativeElement as HTMLElement;
    const component = fixture.componentInstance;
    const control = () =>
      fixture.debugElement.query(By.directive(HyFileUpload)).componentInstance as HyFileUpload;
    await fixture.whenStable();
    expect(host.querySelector('.empty')?.textContent).toBe('Sin archivos');
    const file = new File(['hi'], 'photo.png', { type: 'image/png' });
    component.files.set([file]);
    const reports: Parameters<HyUploader>[1][] = [];
    const reject: ((reason: unknown) => void)[] = [];
    const resolve: ((value: unknown) => void)[] = [];
    component.uploader.set(
      (_file, context) =>
        new Promise((done, fail) => {
          reports.push(context);
          resolve.push(done);
          reject.push(fail);
        }),
    );
    await fixture.whenStable();
    const events: unknown[] = [];
    const upload = control();
    expect(upload.value()).toEqual([file]);
    expect(upload.uploader()).toBe(component.uploader());
    upload.uploadStarted.subscribe((item) => events.push(['started', item]));
    upload.uploadProgress.subscribe((state) => events.push(['progress', state.progress]));
    upload.uploadCancelled.subscribe((item) => events.push(['cancelled', item]));
    upload.uploadFailed.subscribe((state) => events.push(['error', state.error]));
    upload.uploadCompleted.subscribe((state) => events.push(['completed', state.response]));
    host.querySelector<HTMLButtonElement>('.transfer')!.click();
    expect(reports).toHaveLength(1);
    expect(upload.state(file).status).toBe('uploading');
    reports[0]?.progress(1, 4);
    await fixture.whenStable();
    expect(host.querySelector('.file')?.textContent).toBe('photo.png · uploading');
    expect(host.querySelector('progress')?.getAttribute('aria-label')).toBe(
      'Progreso de photo.png',
    );
    expect(host.querySelector('progress')?.value).toBe(25);
    const button = (text: string) =>
      [...host.querySelectorAll('button')].find((item) => item.textContent?.trim() === text)!;
    button('Cancelar carga').click();
    expect(reports[0]?.signal.aborted).toBe(true);
    resolve[0]?.('stale');
    await fixture.whenStable();
    button('Reintentar').click();
    const failure = new Error('offline');
    reject[1]?.(failure);
    await fixture.whenStable();
    expect(host.querySelector('[role="status"]')?.textContent?.trim()).toBe(
      'Error de carga photo.png',
    );
    button('Reintentar').click();
    resolve[2]?.({ id: 'success' });
    await fixture.whenStable();
    expect(host.querySelector('[role="status"]')?.textContent?.trim()).toBe('Listo photo.png');
    expect(events).toEqual([
      ['started', file],
      ['progress', 25],
      ['cancelled', file],
      ['started', file],
      ['error', failure],
      ['started', file],
      ['completed', { id: 'success' }],
    ]);
  });
  it('applies the same restrictions to files supplied by an external picker', async () => {
    const fixture = TestBed.createComponent(HyFileUpload);
    fixture.componentRef.setInput('accept', 'image/*');
    await fixture.whenStable();
    const upload = fixture.componentInstance;
    const image = new File(['image'], 'photo.png', { type: 'image/png' });
    const rejected = vi.fn();
    upload.rejected.subscribe(rejected);
    upload.addFiles([new File(['text'], 'note.txt', { type: 'text/plain' }), image]);
    expect(upload.value()).toEqual([image]);
    expect(rejected).toHaveBeenCalledOnce();
    fixture.componentRef.setInput('disabled', true);
    await fixture.whenStable();
    upload.addFiles([new File(['image'], 'another.png', { type: 'image/png' })]);
    expect(upload.value()).toEqual([image]);
  });
  it('cancels transport, ignores stale progress/results and retries without changing selected files', async () => {
    const fixture = TestBed.createComponent(HyFileUpload);
    const file = new File(['data'], 'report.pdf');
    fixture.componentRef.setInput('value', [file]);
    const requests: {
      signal: AbortSignal;
      progress: (loaded: number, total?: number) => void;
      resolve: (value: unknown) => void;
      reject: (error: unknown) => void;
    }[] = [];
    fixture.componentRef.setInput(
      'uploader',
      (
        _file: File,
        context: { signal: AbortSignal; progress: (loaded: number, total?: number) => void },
      ) => new Promise((resolve, reject) => requests.push({ ...context, resolve, reject })),
    );
    await fixture.whenStable();
    const upload = fixture.componentInstance;
    const first = upload.upload(file);
    requests[0]!.progress(1, 4);
    expect(upload.state(file).progress).toBe(25);
    upload.cancel(file);
    expect(requests[0]!.signal.aborted).toBe(true);
    const second = upload.upload(file);
    requests[0]!.progress(4, 4);
    requests[0]!.resolve('stale');
    await first;
    expect(upload.state(file).status).toBe('uploading');
    expect(upload.state(file).progress).toBe(0);
    requests[1]!.reject(new Error('offline'));
    await second;
    expect(upload.state(file).status).toBe('error');
    const third = upload.upload(file);
    requests[2]!.resolve('ok');
    await third;
    expect(upload.state(file)).toMatchObject({ status: 'success', progress: 100, response: 'ok' });
    expect(upload.value()).toEqual([file]);
    const fourth = upload.upload(file);
    fixture.destroy();
    expect(requests[3]!.signal.aborted).toBe(true);
    requests[3]!.resolve('late');
    await fourth;
  });
  it('transforms asynchronously before validating and abandons superseded preparations', async () => {
    const fixture = TestBed.createComponent(HyFileUpload);
    const pending: { signal: AbortSignal; resolve: (value: File | boolean) => void }[] = [];
    fixture.componentRef.setInput('accept', '.pdf');
    fixture.componentRef.setInput(
      'beforeAdd',
      (_file: File, signal: AbortSignal) =>
        new Promise<File | boolean>((resolve) => pending.push({ signal, resolve })),
    );
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    const choose = (file: File): void => {
      Object.defineProperty(input, 'files', { configurable: true, value: [file] });
      input.dispatchEvent(new Event('change'));
    };
    choose(new File(['old'], 'old.txt'));
    choose(new File(['new'], 'new.txt'));
    expect(pending[0]!.signal.aborted).toBe(true);
    const transformed = new File(['pdf'], 'converted.pdf');
    pending[1]!.resolve(transformed);
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toEqual([transformed]);
    expect(fixture.componentInstance.preparing()).toBe(false);
    pending[0]!.resolve(new File(['stale'], 'stale.pdf'));
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toEqual([transformed]);
  });
  it('honors asynchronous removal vetoes and exposes preview/download failures', async () => {
    const fixture = TestBed.createComponent(HyFileUpload);
    const file = new File(['pdf'], 'report.pdf');
    fixture.componentRef.setInput('value', [file]);
    fixture.componentRef.setInput('beforeRemove', async () => false);
    fixture.componentRef.setInput('previewFile', async () => 'https://example.test/preview.png');
    fixture.componentRef.setInput('downloadFile', async () => {
      throw new Error('offline');
    });
    fixture.componentRef.setInput('directory', true);
    fixture.componentRef.setInput('labels', {
      remove: 'Delete',
      preview: 'View',
      download: 'Save',
    });
    await fixture.whenStable();
    const upload = fixture.componentInstance;
    expect(fixture.nativeElement.querySelector('input').hasAttribute('webkitdirectory')).toBe(true);
    expect(fixture.nativeElement.querySelector('[aria-label="Delete report.pdf"]')).not.toBeNull();
    expect(await upload.removeFile(file)).toBe(false);
    await upload.preview(file);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('img').getAttribute('src')).toBe(
      'https://example.test/preview.png',
    );
    const errors: unknown[] = [];
    upload.actionFailed.subscribe((event) => errors.push(event));
    await upload.download(file);
    expect(errors).toEqual([{ file, error: new Error('offline') }]);
    fixture.componentRef.setInput('beforeRemove', async () => true);
    expect(await upload.removeFile(file)).toBe(true);
    await fixture.whenStable();
    expect(upload.value()).toEqual([]);
    expect(upload.states()).toEqual([]);
  });
  it('preserves an accepted file when a replacement is rejected', async () => {
    const fixture = TestBed.createComponent(HyFileUpload);
    const previous = new File(['ok'], 'accepted.pdf');
    fixture.componentRef.setInput('value', [previous]);
    fixture.componentRef.setInput('accept', '.pdf');
    await fixture.whenStable();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [new File(['x'], 'wrong.txt')],
    });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toEqual([previous]);
  });
  it('applies accept, byte size, count limits, removal, and disabled state', async () => {
    const fixture = TestBed.createComponent(HyFileUpload);
    fixture.componentRef.setInput('accept', '.pdf');
    fixture.componentRef.setInput('maxSize', 5);
    fixture.componentRef.setInput('multiple', true);
    fixture.componentRef.setInput('maxFiles', 1);
    await fixture.whenStable();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    Object.defineProperty(input, 'files', {
      configurable: true,
      value: [
        new File(['ok'], 'one.pdf'),
        new File(['other'], 'two.pdf'),
        new File(['x'], 'x.txt'),
        new File(['too large'], 'big.pdf'),
      ],
    });
    input.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(fixture.componentInstance.value().map((file) => file.name)).toEqual(['one.pdf']);
    expect(fixture.nativeElement.textContent).toContain('file limit reached');
    expect(fixture.nativeElement.textContent).toContain('not accepted');
    expect(fixture.nativeElement.textContent).toContain('too large');
    fixture.componentRef.setInput('disabled', true);
    await fixture.whenStable();
    expect(input.disabled).toBe(true);
    fixture.componentRef.setInput('disabled', false);
    await fixture.whenStable();
    fixture.nativeElement.querySelector('button').click();
    await fixture.whenStable();
    expect(fixture.componentInstance.value()).toEqual([]);
  });
});

it('traverses nested directory drops across batches and preserves relative paths', async () => {
  const fixture = TestBed.createComponent(HyFileUpload);
  fixture.componentRef.setInput('directory', true);
  fixture.componentRef.setInput('multiple', true);
  await fixture.whenStable();
  const entry = (path: string) => ({
    isFile: true,
    isDirectory: false,
    fullPath: path,
    file: (resolve: (file: File) => void) =>
      resolve(new File(['x'], 'notes.txt', { lastModified: 0 })),
  });
  const nested = {
    isDirectory: true,
    createReader: () => {
      const batches = [[entry('/folder/nested/notes.txt')], []];
      return {
        readEntries: (resolve: (batch: unknown[]) => void) => resolve(batches.shift() ?? []),
      };
    },
  };
  const root = {
    isDirectory: true,
    createReader: () => {
      const batches = [[entry('/folder/notes.txt')], [nested], []];
      return {
        readEntries: (resolve: (batch: unknown[]) => void) => resolve(batches.shift() ?? []),
      };
    },
  };
  const event = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', {
    value: { items: [{ webkitGetAsEntry: () => root }], files: [] },
  });
  fixture.nativeElement.querySelector('.dropzone').dispatchEvent(event);
  await vi.waitFor(() =>
    expect(fixture.componentInstance.value().map((file) => file.webkitRelativePath)).toEqual([
      'folder/notes.txt',
      'folder/nested/notes.txt',
    ]),
  );
});

// Stands in for the Enter key: synthetic key events do not activate controls, so a keydown
// that nothing cancels clicks a focused, enabled button, as a browser does.
function pressEnter(): void {
  const target = document.activeElement;
  const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  if (target?.dispatchEvent(event) && target instanceof HTMLButtonElement && !target.disabled)
    target.click();
}

describe('upload result', () => {
  async function setup(names: readonly string[]) {
    const fixture = TestBed.createComponent(HyFileUpload);
    const files = names.map((name) => new File(['data'], name));
    const requests: { resolve: (value: unknown) => void; reject: (error: unknown) => void }[] = [];
    fixture.componentRef.setInput('value', files);
    fixture.componentRef.setInput('multiple', true);
    fixture.componentRef.setInput(
      'uploader',
      () => new Promise((resolve, reject) => requests.push({ resolve, reject })),
    );
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const row = (index: number) => host.querySelectorAll('.hy-upload-files > li')[index]!;
    const button = (index: number, text: string) =>
      [...row(index).querySelectorAll('button')].find((item) => item.textContent?.trim() === text)!;
    const status = (index: number) => row(index).querySelector('[role="status"]')!;
    // Lets an uploader result reach the component before the view settles.
    const settle = async () => {
      await new Promise((done) => setTimeout(done));
      await fixture.whenStable();
    };
    return { fixture, files, requests, host, row, button, status, settle };
  }

  it('swaps status text at once and keeps one enabled result control in a fixed slot', async () => {
    const { fixture, requests, row, button, status, settle } = await setup(['report.pdf']);
    const slot = row(0).querySelector('.hy-upload-result')!;
    const live = status(0);
    const remove = button(0, 'Remove');
    const shown = () => [...slot.children].filter((layer) => !(layer as HTMLElement).inert);
    const enabled = () =>
      [...slot.querySelectorAll('button')]
        .filter((item) => !item.disabled)
        .map((item) => item.textContent?.trim());
    expect(slot.children).toHaveLength(4);
    expect(live.textContent?.trim()).toBe('');
    expect(enabled()).toEqual(['Upload']);
    button(0, 'Upload').click();
    await fixture.whenStable();
    expect(live.textContent?.trim()).toBe('Uploading report.pdf');
    expect(shown()[0]!.querySelector('progress')).not.toBeNull();
    expect(enabled()).toEqual(['Cancel upload']);
    button(0, 'Upload').click();
    expect(requests).toHaveLength(1);
    requests[0]!.reject(new Error('offline'));
    await settle();
    expect(live.textContent?.trim()).toBe('Upload failed report.pdf');
    expect(enabled()).toEqual(['Retry upload']);
    button(0, 'Retry upload').click();
    requests[1]!.resolve('ok');
    await settle();
    expect(live.textContent?.trim()).toBe('Completed report.pdf');
    expect(slot.querySelector('.shown')).toBe(slot.querySelector('.done'));
    expect(enabled()).toEqual([]);
    expect(status(0)).toBe(live);
    expect(row(0).querySelector('.hy-upload-result')).toBe(slot);
    expect(button(0, 'Remove')).toBe(remove);
  });

  it('moves focus to the control that replaces the focused one, never onto Cancel or Remove', async () => {
    const { fixture, requests, row, button, status, settle } = await setup(['report.pdf']);
    const progress = row(0).querySelector('progress');
    button(0, 'Upload').focus();
    button(0, 'Upload').click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(progress);
    button(0, 'Cancel upload').focus();
    button(0, 'Cancel upload').click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(button(0, 'Retry upload'));
    button(0, 'Retry upload').click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(progress);
    requests[1]!.resolve('ok');
    await settle();
    expect(document.activeElement).toBe(status(0));
    expect(status(0).getAttribute('aria-label')).toBe('Completed report.pdf');
  });

  it('still moves focus that was on the result control and has fallen to the body', async () => {
    const { fixture, row, button } = await setup(['report.pdf']);
    button(0, 'Upload').focus();
    button(0, 'Upload').click();
    // blur() stands in for an engine that drops focus from the disabled control before the move.
    (document.activeElement as HTMLElement).blur();
    await fixture.whenStable();
    expect(document.activeElement).toBe(row(0).querySelector('progress'));
  });

  it('leaves focus alone when it is not on the result controls', async () => {
    const { requests, button, settle } = await setup(['report.pdf']);
    button(0, 'Upload').click();
    button(0, 'Remove').focus();
    requests[0]!.resolve('ok');
    await settle();
    expect(document.activeElement).toBe(button(0, 'Remove'));
  });

  it('gives each file its own row, so removal leaves no state behind', async () => {
    const { fixture, files, requests, host, row, button, settle } = await setup([
      'a.pdf',
      'b.pdf',
      'c.pdf',
    ]);
    button(0, 'Upload').click();
    requests[0]!.resolve('ok');
    await settle();
    expect(row(0).querySelector('.shown.done')).not.toBeNull();
    const second = row(1);
    button(0, 'Remove').focus();
    button(0, 'Remove').click();
    await settle();
    expect(fixture.componentInstance.value()).toEqual(files.slice(1));
    expect(row(0)).toBe(second);
    expect(row(0).querySelector('.shown')?.textContent?.trim()).toBe('Upload');
    expect(document.activeElement).toBe(row(0).querySelector('.hy-upload-name'));
    button(1, 'Remove').focus();
    button(1, 'Remove').click();
    await settle();
    expect(document.activeElement).toBe(row(0).querySelector('.hy-upload-name'));
    button(0, 'Remove').focus();
    button(0, 'Remove').click();
    await settle();
    expect(document.activeElement).toBe(host.querySelector('input'));
  });

  it('moves focus to the next file name after a removal, so a second Enter removes nothing', async () => {
    const { fixture, files, row, button, settle } = await setup(['a.pdf', 'b.pdf', 'c.pdf']);
    button(0, 'Remove').focus();
    pressEnter();
    await settle();
    expect(fixture.componentInstance.value()).toEqual(files.slice(1));
    const name = row(0).querySelector('.hy-upload-name');
    expect(document.activeElement).toBe(name);
    expect(name?.textContent).toContain('b.pdf');
    pressEnter();
    await settle();
    expect(fixture.componentInstance.value()).toEqual(files.slice(1));
    expect(document.activeElement).toBe(name);
  });

  it('moves focus to the previous file name after the last row, then to the file picker', async () => {
    const { fixture, files, host, row, button, settle } = await setup(['a.pdf', 'b.pdf']);
    button(1, 'Remove').focus();
    pressEnter();
    await settle();
    expect(fixture.componentInstance.value()).toEqual([files[0]]);
    expect(document.activeElement).toBe(row(0).querySelector('.hy-upload-name'));
    pressEnter();
    await settle();
    expect(fixture.componentInstance.value()).toEqual([files[0]]);
    button(0, 'Remove').focus();
    pressEnter();
    await settle();
    expect(fixture.componentInstance.value()).toEqual([]);
    expect(document.activeElement).toBe(host.querySelector('.dropzone > input[type="file"]'));
  });

  it('does not take focus back after a slow removal if the user moved on', async () => {
    const { fixture, button, settle } = await setup(['a.pdf', 'b.pdf']);
    let allow!: (value: boolean) => void;
    fixture.componentRef.setInput(
      'beforeRemove',
      () => new Promise<boolean>((done) => (allow = done)),
    );
    await fixture.whenStable();
    button(0, 'Remove').focus();
    button(0, 'Remove').click();
    (document.activeElement as HTMLElement).blur();
    allow(true);
    await settle();
    expect(fixture.componentInstance.value()).toHaveLength(1);
    expect(document.activeElement).toBe(document.body);
  });
});

@Component({
  imports: [HyFileUpload],
  template: `
    <hy-file-upload
      [value]="files"
      [uploader]="uploader"
      [toolbarTemplate]="toolbar"
      [fileTemplate]="item"
    />
    <ng-template #toolbar let-files>
      <ul class="summary">
        @for (file of files; track file) {
          <li>
            <button type="button" class="remove">{{ file.name }}</button>
          </li>
        }
      </ul>
    </ng-template>
    <ng-template #item let-file
      ><span class="hy-upload-result">{{ file.name }}</span></ng-template
    >
  `,
})
class UploadListToolbarHost {
  readonly files = [new File(['a'], 'a.pdf'), new File(['b'], 'b.pdf')];
  readonly requests: ((value: unknown) => void)[] = [];
  readonly uploader: HyUploader = () => new Promise((done) => this.requests.push(done));
}

it('finds its own rows when templates render lists and look-alike classes', async () => {
  const fixture = TestBed.createComponent(UploadListToolbarHost);
  await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  const second = host.querySelectorAll('.hy-upload-files > li')[1]!;
  second.querySelector<HTMLButtonElement>('button')!.focus();
  second.querySelector<HTMLButtonElement>('button')!.click();
  await fixture.whenStable();
  expect(document.activeElement).toBe(second.querySelector('progress'));
  const removes = host.querySelectorAll<HTMLButtonElement>('.hy-upload-remove');
  removes[0]!.focus();
  removes[0]!.click();
  await new Promise((done) => setTimeout(done));
  await fixture.whenStable();
  expect(document.activeElement).toBe(host.querySelector('.hy-upload-name'));
  expect(document.activeElement?.textContent?.trim()).toMatch(/^b\.pdf/);
});

@Component({
  imports: [HyFileUpload],
  template: `
    <hy-file-upload [value]="files" [fileTemplate]="item" />
    <ng-template #item let-file
      ><a href="#" class="receipt">Receipt for {{ file.name }}</a></ng-template
    >
  `,
})
class UploadCustomRowHost {
  readonly files = [new File(['a'], 'a.pdf'), new File(['b'], 'b.pdf')];
}

it('moves focus to a custom row without naming it by the file, so its own text is read', async () => {
  const fixture = TestBed.createComponent(UploadCustomRowHost);
  await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  const remove = host.querySelector<HTMLButtonElement>('.hy-upload-remove')!;
  remove.focus();
  remove.click();
  await new Promise((done) => setTimeout(done));
  await fixture.whenStable();
  const name = host.querySelector('.hy-upload-name')!;
  expect(document.activeElement).toBe(name);
  expect(name.textContent?.trim()).toBe('Receipt for b.pdf');
  expect(name.hasAttribute('aria-label')).toBe(false);
  expect(name.hasAttribute('role')).toBe(false);
});

@Component({
  imports: [HyFileUpload],
  template: `
    <hy-file-upload [value]="files" [uploader]="uploader" (uploadCompleted)="next.focus()" />
    <button #next type="button" class="next">Next</button>
  `,
})
class UploadNextStepHost {
  readonly files = [new File(['a'], 'a.pdf')];
  readonly requests: ((value: unknown) => void)[] = [];
  readonly uploader: HyUploader = () => new Promise((done) => this.requests.push(done));
}

it('keeps focus where an uploadCompleted handler moves it', async () => {
  const fixture = TestBed.createComponent(UploadNextStepHost);
  await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  const upload = host.querySelector<HTMLButtonElement>('.hy-upload-result button')!;
  upload.focus();
  upload.click();
  await fixture.whenStable();
  expect(document.activeElement).toBe(host.querySelector('progress'));
  fixture.componentInstance.requests[0]!('ok');
  await new Promise((done) => setTimeout(done));
  await fixture.whenStable();
  expect(host.querySelector('[role="status"]')?.textContent).toContain('Completed');
  expect(document.activeElement).toBe(host.querySelector('.next'));
});

@Component({
  imports: [HyFileUpload],
  template: `
    <hy-file-upload [(value)]="files" />
    <button #add type="button" class="add">Add files</button>
  `,
})
class UploadEmptyStateHost {
  readonly files = signal<readonly File[]>([new File(['a'], 'a.pdf')]);
  private readonly add = viewChild.required<ElementRef<HTMLButtonElement>>('add');
  constructor() {
    effect(() => {
      if (!this.files().length) this.add().nativeElement.focus();
    });
  }
}

it('keeps focus where the host moves it when the last file is removed', async () => {
  const fixture = TestBed.createComponent(UploadEmptyStateHost);
  await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  const remove = host.querySelector<HTMLButtonElement>('.hy-upload-remove')!;
  remove.focus();
  remove.click();
  await new Promise((done) => setTimeout(done));
  await fixture.whenStable();
  expect(fixture.componentInstance.files()).toEqual([]);
  expect(document.activeElement).toBe(host.querySelector('.add'));
});

it('moves focus to the neighbour of the removed row after the list changed during beforeRemove', async () => {
  const fixture = TestBed.createComponent(HyFileUpload);
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((name) => new File([name], name + '.pdf')) as [
    File,
    File,
    File,
    File,
  ];
  let confirm!: (ok: boolean) => void;
  fixture.componentRef.setInput('value', [a, b, c, d]);
  fixture.componentRef.setInput('beforeRemove', (file: File) =>
    file === b ? new Promise<boolean>((resolve) => (confirm = resolve)) : true,
  );
  await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  const removeB = host.querySelector<HTMLButtonElement>('[aria-label="Remove b.pdf"]')!;
  removeB.focus();
  removeB.click();
  await fixture.componentInstance.removeFile(a);
  await fixture.whenStable();
  confirm(true);
  await new Promise((done) => setTimeout(done));
  await fixture.whenStable();
  expect(fixture.componentInstance.value()).toEqual([c, d]);
  expect(document.activeElement).toBe(host.querySelector('.hy-upload-name'));
  expect(document.activeElement?.textContent).toContain('c.pdf');
});

it('runs uploads and teardown on a server DOM without getRootNode', async () => {
  const fixture = TestBed.createComponent(HyFileUpload);
  const file = new File(['pdf'], 'report.pdf');
  fixture.componentRef.setInput('value', [file]);
  fixture.componentRef.setInput('uploader', () => new Promise(() => undefined));
  await fixture.whenStable();
  // Domino, the server DOM, has no getRootNode.
  Object.defineProperty(fixture.nativeElement, 'getRootNode', { value: undefined });
  const upload = fixture.componentInstance;
  void upload.upload(file);
  await fixture.whenStable();
  expect(upload.states()[0]?.status).toBe('uploading');
  expect(() => fixture.destroy()).not.toThrow();
});

it('moves focus to the right neighbour when removals confirmed together finish in one tick', async () => {
  const fixture = TestBed.createComponent(HyFileUpload);
  const [a, b, c, d] = ['a', 'b', 'c', 'd'].map((name) => new File([name], name + '.pdf')) as [
    File,
    File,
    File,
    File,
  ];
  let confirm!: (ok: boolean) => void;
  // One dialog confirms a batch, so every removal waits on the same promise.
  const batch = new Promise<boolean>((resolve) => (confirm = resolve));
  fixture.componentRef.setInput('value', [a, b, c, d]);
  fixture.componentRef.setInput('beforeRemove', () => batch);
  await fixture.whenStable();
  const host = fixture.nativeElement as HTMLElement;
  host.querySelector<HTMLButtonElement>('[aria-label="Remove a.pdf"]')!.click();
  const removeB = host.querySelector<HTMLButtonElement>('[aria-label="Remove b.pdf"]')!;
  removeB.focus();
  removeB.click();
  confirm(true);
  await new Promise((done) => setTimeout(done));
  await fixture.whenStable();
  expect(fixture.componentInstance.value()).toEqual([c, d]);
  expect(document.activeElement).toBe(host.querySelector('.hy-upload-name'));
  expect(document.activeElement?.textContent).toContain('c.pdf');
});

it('uses app upload labels and validation messages with explicit overrides and built-in fallbacks', async () => {
  TestBed.configureTestingModule({
    providers: [
      provideHyalo({
        locale: 'de',
        messages: [
          localeMessages('de', HY_FILE_UPLOAD_MESSAGES, {
            choose: 'Dateien wählen',
            invalidType: (file) => file.name + ': unzulässig',
            remove: 'Entfernen',
          }),
        ],
      }),
    ],
  });
  const f = TestBed.createComponent(HyFileUpload);
  f.componentRef.setInput('accept', '.pdf');
  await f.whenStable();
  expect(f.nativeElement.textContent).toContain('Dateien wählen');
  expect(f.nativeElement.textContent).toContain('Maximum 10 MB per file');
  const error = vi.fn();
  f.componentInstance.rejected.subscribe(error);
  f.componentInstance.addFiles([new File(['x'], 'note.txt', { type: 'text/plain' })]);
  await f.whenStable();
  expect(error).toHaveBeenCalledWith(['note.txt: unzulässig']);
  f.componentRef.setInput('value', [new File(['ok'], 'accepted.pdf')]);
  f.componentRef.setInput('labels', { remove: 'Delete locally' });
  await f.whenStable();
  expect(f.nativeElement.querySelector('.hy-upload-remove').textContent.trim()).toBe(
    'Delete locally',
  );
  TestBed.inject(HyLocale).setLocale('fa');
  await f.whenStable();
  expect(f.nativeElement.textContent).toContain('فایل‌ها را انتخاب کنید');
  expect(f.nativeElement.querySelector('.hy-upload-remove').textContent.trim()).toBe(
    'Delete locally',
  );
});

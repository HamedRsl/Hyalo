import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { HyField } from '@hyalo/angular/field';
import { HyFileUpload, type HyUploader } from '@hyalo/angular/file-upload';
import { DocsApiTable, type ApiRow } from '../shared/api-table';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';
import { DocsImport } from '../shared/import';
import { EXAMPLE } from './examples/file-upload';
@Component({
  selector: 'docs-file-upload-page',
  imports: [DocsPage, DocsExample, DocsImport, DocsApiTable, HyField, HyFileUpload],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './file-upload.html',
})
export default class HyFileUploadPage {
  protected readonly examples = [EXAMPLE] as const;
  protected readonly files = signal<readonly File[]>([]);
  private readonly tried = new WeakSet<File>();
  private newFiles = 0;
  // The first try of every second file fails halfway, so the retry can be seen to recover.
  protected readonly simulate: HyUploader = (file, { signal, progress }) =>
    new Promise((resolve, reject) => {
      const fails = !this.tried.has(file) && this.newFiles++ % 2 === 1;
      this.tried.add(file);
      let chunks = 0;
      const tick = setInterval(() => {
        progress(++chunks, 4);
        if (fails && chunks === 2) {
          clearInterval(tick);
          reject(new Error('Network error'));
        } else if (chunks === 4) {
          clearInterval(tick);
          resolve({ name: file.name });
        }
      }, 240);
      signal.addEventListener(
        'abort',
        () => {
          clearInterval(tick);
          resolve(undefined);
        },
        { once: true },
      );
    });
  protected readonly rows: readonly ApiRow[] = [
    { name: 'value', type: 'readonly File[]', default: '[]', description: 'Selected files model.' },
    { name: 'accept', type: 'string', description: 'Comma-separated MIME types or extensions.' },
    {
      name: 'multiple',
      type: 'boolean',
      default: 'false',
      description: 'Allows selecting more than one file.',
    },
    { name: 'maxSize', type: 'number', description: 'Maximum size per file in bytes.' },
    { name: 'maxFiles', type: 'number', description: 'Maximum number of queued files.' },
    {
      name: 'uploader',
      type: 'HyUploader',
      description: 'Optional transport function enabling upload, progress, cancel, and retry.',
    },
    {
      name: 'labels',
      type: 'Partial<HyFileUploadLabels>',
      description: 'Overrides visible action, progress, status, and validation text.',
    },
    {
      name: 'fileTemplate / toolbarTemplate',
      type: 'TemplateRef',
      description: 'Custom templates for individual file rows and the upload toolbar.',
    },
    {
      name: 'rejected',
      type: 'output<string[]>',
      description: 'Emits validation reasons for rejected files.',
    },
    {
      name: 'addFiles(files)',
      type: '(files: FileList | readonly File[]) => void',
      description:
        'Queues files programmatically with the same validation as browsing or dropping.',
    },
  ];
}

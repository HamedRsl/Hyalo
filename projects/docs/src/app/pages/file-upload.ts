import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { HyField } from '@hyalo/angular/field';
import { HyFileUpload, type HyUploader } from '@hyalo/angular/file-upload';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';
import { EXAMPLE } from './examples/file-upload';
@Component({
  selector: 'docs-file-upload-page',
  imports: [DocsPage, DocsExample, HyField, HyFileUpload],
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
}

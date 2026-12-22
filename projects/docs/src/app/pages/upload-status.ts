import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { HyFileUpload, type HyUploadState, type HyUploader } from '@hyalo/angular/file-upload';
import { HyProgress } from '@hyalo/angular/progress';
import { HyStatusIsland, type HyIslandStatus } from '@hyalo/angular/status-island';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';
import { EXAMPLE } from './examples/upload-status';

@Component({
  selector: 'docs-upload-status-page',
  imports: [HyFileUpload, HyProgress, HyStatusIsland, DocsPage, DocsExample],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './upload-status.html',
  styleUrl: './upload-status.css',
})
export default class Page {
  protected readonly example = EXAMPLE;
  protected readonly files = signal<readonly File[]>([]);
  protected readonly fail = signal(false);
  protected readonly detailsOpen = signal(false);
  protected readonly uploadState = signal<HyUploadState | null>(null);
  protected readonly current = computed(() => {
    const state = this.uploadState();
    return state && this.files().includes(state.file) ? state : null;
  });
  protected readonly items = computed<readonly HyIslandStatus[]>(() => {
    const state = this.current();
    if (!state) return [];
    const base = { id: 'attachment', dismissible: false };
    switch (state.status) {
      case 'uploading':
        return [
          {
            ...base,
            label: 'Uploading attachment',
            detail: state.file.name,
            progress: state.progress,
          },
        ];
      case 'success':
        return [{ ...base, label: 'Upload complete', detail: state.file.name, tone: 'success' }];
      case 'error':
      case 'cancelled':
        return [
          {
            ...base,
            label: state.status === 'error' ? 'Upload failed' : 'Upload cancelled',
            detail: state.file.name,
            tone: 'warning',
            action: { id: 'retry', label: 'Retry upload' },
          },
        ];
      default:
        return [];
    }
  });

  protected readonly simulate: HyUploader = (_file, { signal, progress }) => {
    const fail = this.fail();
    this.fail.set(false);
    return new Promise<void>((resolve, reject) => {
      let loaded = 0;
      const cancel = (): void => {
        clearInterval(timer);
        reject(signal.reason);
      };
      const timer = setInterval(() => {
        loaded += 10;
        progress(loaded, 100);
        if (loaded < 100) return;
        clearInterval(timer);
        signal.removeEventListener('abort', cancel);
        if (fail) reject(new Error('Simulated upload failure.'));
        else resolve();
      }, 160);
      if (signal.aborted) cancel();
      else signal.addEventListener('abort', cancel, { once: true });
    });
  };

  protected start(file: File): void {
    this.uploadState.set({ file, status: 'uploading', progress: 0 });
  }

  protected cancel(file: File): void {
    this.uploadState.set({ file, status: 'cancelled', progress: null });
  }

  protected retry(upload: HyFileUpload): void {
    const state = this.current();
    if (state?.status !== 'error' && state?.status !== 'cancelled') return;
    this.detailsOpen.set(false);
    void upload.upload(state.file);
  }
}

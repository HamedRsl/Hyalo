import { EXAMPLES } from './examples/pwa';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { HyLocale, pickLocaleMessages } from '@hyalo/angular/core';
import { HyAlert } from '@hyalo/angular/alert';
import { HyStatus } from '@hyalo/angular/badge';
import { HyButton } from '@hyalo/angular/button';
import { HyCodeBlock } from '@hyalo/angular/code-block';
import { HyDialog } from '@hyalo/angular/dialog';
import { HyField, HyInput } from '@hyalo/angular/field';
import { DocsPage } from '../shared/page';
import { DocsExample } from '../shared/example';

/** Where the draft is kept on this device, so it survives a reload and works offline. */
const DRAFT_KEY = 'pwa-example-draft';

/** Chromium's install event. Safari and Firefox never fire it. */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<unknown>;
}

@Component({
  selector: 'docs-pwa-page',
  imports: [DocsPage, DocsExample, HyAlert, HyStatus, HyButton, HyCodeBlock, HyField, HyInput],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './pwa.html',
  styleUrl: './pwa.css',
})
export default class PwaPage {
  protected readonly examples = EXAMPLES;

  private readonly dialog = inject(HyDialog);
  private readonly destroyRef = inject(DestroyRef);
  private readonly locale = inject(HyLocale).locale;
  protected readonly text = computed(() =>
    pickLocaleMessages(
      {
        en: {
          online: 'Online',
          offline: 'Offline',
          installed: 'Installed',
          install: 'Install app',
          installFromMenu: 'Install it from the address bar or the browser menu.',
          installManually:
            'In Safari, choose Share, then Add to Home Screen or Add to Dock. Some browsers cannot install web apps.',
          offlineHeading: 'You are offline',
          offlineBody: 'Keep editing. Saved changes stay on this device until you reconnect.',
          updateHeading: 'A new version is ready',
          updateBody: 'Reload to start using it.',
          reload: 'Reload',
          updated: 'Updated to the new version.',
          draft: 'Draft note',
          save: 'Save draft',
          unsaved: 'Unsaved changes',
          saved: 'All changes saved',
          saveFailed: 'Could not save on this device. Keep this tab open and try again.',
          confirmTitle: 'Reload and lose unsaved changes?',
          confirmMessage: 'Keep editing to save first. The update waits until you reload.',
          confirmLabel: 'Reload anyway',
          cancelLabel: 'Keep editing',
          controls: 'Demo controls',
          goOffline: 'Go offline',
          goOnline: 'Go online',
          ship: 'Ship an update',
          offerInstall: 'Offer install prompt',
        },
        fa: {
          online: 'آنلاین',
          offline: 'آفلاین',
          installed: 'نصب‌شده',
          install: 'نصب برنامه',
          installFromMenu: 'برنامه را از نوار نشانی یا منوی مرورگر نصب کنید.',
          installManually:
            'در سافاری Share و سپس Add to Home Screen یا Add to Dock را بزنید. برخی مرورگرها برنامهٔ وب را نصب نمی‌کنند.',
          offlineHeading: 'اتصال قطع است',
          offlineBody:
            'به ویرایش ادامه دهید. تغییرات ذخیره‌شده تا وصل شدن دوباره روی همین دستگاه می‌ماند.',
          updateHeading: 'نسخهٔ تازه آماده است',
          updateBody: 'برای استفاده از آن، صفحه را دوباره بارگذاری کنید.',
          reload: 'بارگذاری دوباره',
          updated: 'نسخهٔ تازه بارگذاری شد.',
          draft: 'یادداشت پیش‌نویس',
          save: 'ذخیرهٔ پیش‌نویس',
          unsaved: 'تغییرات ذخیره‌نشده',
          saved: 'همهٔ تغییرات ذخیره شد',
          saveFailed: 'روی این دستگاه ذخیره نشد. این زبانه را باز نگه دارید و دوباره امتحان کنید.',
          confirmTitle: 'صفحه دوباره بارگذاری شود؟ تغییرات ذخیره‌نشده از بین می‌رود.',
          confirmMessage:
            'برای ذخیره به ویرایش برگردید. به‌روزرسانی تا بارگذاری دوباره منتظر می‌ماند.',
          confirmLabel: 'بارگذاری در هر صورت',
          cancelLabel: 'ادامهٔ ویرایش',
          controls: 'کنترل‌های نمایشی',
          goOffline: 'رفتن به حالت آفلاین',
          goOnline: 'برگشت به حالت آنلاین',
          ship: 'انتشار نسخهٔ تازه',
          offerInstall: 'پیشنهاد نصب',
        },
      },
      this.locale(),
    ),
  );

  protected readonly online = signal(true);
  protected readonly installed = signal(false);
  protected readonly promptSupported = signal(false);
  protected readonly installPrompt = signal<BeforeInstallPromptEvent | null>(null);
  protected readonly updateReady = signal(false);
  protected readonly updated = signal(false);
  protected readonly draft = signal('');
  protected readonly saved = signal('');
  protected readonly saveFailed = signal(false);
  protected readonly unsaved = computed(() => this.draft() !== this.saved());
  protected readonly saveStatus = computed(() => {
    const text = this.text();
    if (!this.unsaved()) return text.saved;
    return this.saveFailed() ? text.saveFailed : text.unsaved;
  });
  private readonly note = viewChild.required<ElementRef<HTMLTextAreaElement>>('note');
  protected readonly serviceWorkerCode = `// app.config.ts
provideServiceWorker('ngsw-worker.js', {
  enabled: !isDevMode(),
  registrationStrategy: 'registerWhenStable:30000',
}),

// In the root component or a root service, so an update that
// arrives while another route is open is not missed
inject(SwUpdate)
  .versionUpdates.pipe(
    filter((event) => event.type === 'VERSION_READY'),
    takeUntilDestroyed(),
  )
  .subscribe(() => this.updateReady.set(true));

// In reload(), after the unsaved work check
document.location.reload();`;

  constructor() {
    afterNextRender(() => {
      const listening = new AbortController();
      const options = { signal: listening.signal };
      this.destroyRef.onDestroy(() => listening.abort());
      // Storage exists only in the browser, so restore here and not during prerendering.
      this.restoreDraft();
      const readConnection = (): void => this.online.set(navigator.onLine);
      readConnection();
      // Any installed display mode, such as standalone or window-controls-overlay.
      this.installed.set(matchMedia('not (display-mode: browser)').matches);
      // Only Chromium browsers can offer the prompt; elsewhere, explain the manual steps.
      this.promptSupported.set('onbeforeinstallprompt' in window);
      // Another tab of the app can replace the stored draft. Compare against what storage now
      // holds, so this tab stops calling its own draft saved and the reload asks again.
      window.addEventListener(
        'storage',
        (event) => {
          if (event.storageArea !== localStorage) return;
          if (event.key === DRAFT_KEY || event.key === null) this.saved.set(event.newValue ?? '');
        },
        options,
      );
      window.addEventListener('online', readConnection, options);
      window.addEventListener('offline', readConnection, options);
      window.addEventListener(
        'beforeinstallprompt',
        (event) => {
          // Hold the event so the page can show the prompt from its own button.
          event.preventDefault();
          this.installPrompt.set(event as BeforeInstallPromptEvent);
        },
        options,
      );
      window.addEventListener(
        'appinstalled',
        () => {
          this.installed.set(true);
          this.installPrompt.set(null);
        },
        options,
      );
    });
  }

  protected install(): void {
    // An event can show the prompt only once. Accepting it fires appinstalled.
    const event = this.installPrompt();
    this.installPrompt.set(null);
    // The button leaves with the held event, so keep keyboard focus in the page.
    this.note().nativeElement.focus();
    void event?.prompt();
  }

  protected save(): void {
    const draft = this.draft();
    try {
      // Mark the draft saved only once the device holds it, so a reload can bring it back.
      localStorage.setItem(DRAFT_KEY, draft);
      this.saved.set(draft);
      this.saveFailed.set(false);
    } catch {
      // Storage can be full or blocked, as in some private windows. The draft stays unsaved.
      this.saveFailed.set(true);
    }
  }

  private restoreDraft(): void {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(DRAFT_KEY);
    } catch {
      // Storage is blocked, so there is no draft to bring back.
    }
    this.draft.set(stored ?? '');
    this.saved.set(stored ?? '');
    this.saveFailed.set(false);
  }

  // Stands in for the browser: the fake prompt accepts at once, like a user would.
  protected offerInstall(): void {
    const offer = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => window.dispatchEvent(new Event('appinstalled')),
    });
    window.dispatchEvent(offer);
  }

  protected dismissUpdate(): void {
    this.updateReady.set(false);
    // The dismiss button leaves with the banner, so keep keyboard focus in the page.
    this.note().nativeElement.focus();
  }

  protected shipUpdate(): void {
    this.updated.set(false);
    this.updateReady.set(true);
  }

  protected async reload(): Promise<void> {
    if (this.unsaved()) {
      const text = this.text();
      const confirmed = await this.dialog.confirm({
        title: text.confirmTitle,
        message: text.confirmMessage,
        confirmLabel: text.confirmLabel,
        cancelLabel: text.cancelLabel,
        tone: 'danger',
      });
      if (!confirmed) return;
    }
    // Stands in for document.location.reload(), which opens the version that is ready.
    // Like a real reload, the page starts again from the draft stored on the device.
    this.restoreDraft();
    this.updateReady.set(false);
    this.updated.set(true);
    // The Reload button leaves with the banner, so keep keyboard focus in the page.
    this.note().nativeElement.focus();
  }
}

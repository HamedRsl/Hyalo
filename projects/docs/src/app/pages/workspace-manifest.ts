import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, Directive, DOCUMENT, inject, type OnInit, PLATFORM_ID } from '@angular/core';

@Directive({ selector: '[docsWorkspaceManifest]' })
export class DocsWorkspaceManifest implements OnInit {
  private readonly document = inject(DOCUMENT);
  private readonly destroy = inject(DestroyRef);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  ngOnInit(): void {
    const head = this.document.head;
    let link = head.querySelector<HTMLLinkElement>('link[data-docs-workspace]');
    if (!link) {
      link = this.document.createElement('link');
      link.rel = 'manifest';
      link.href = 'workspace.webmanifest';
      link.setAttribute('data-docs-workspace', '');
      head.appendChild(link);
    }
    if (this.browser) {
      const manifest = link;
      this.destroy.onDestroy(() => manifest.remove());
    }
  }
}

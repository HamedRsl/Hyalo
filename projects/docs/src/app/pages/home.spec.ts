import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import hyaloPackage from '../../../../hyalo/package.json';
import { NAV } from '../nav';
import HomePage from './home';

describe('HomePage onboarding', () => {
  it('displays package version, computed component count, ng add install, overlays and next steps', async () => {
    TestBed.configureTestingModule({ imports: [HomePage], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(HomePage);
    await fixture.whenStable();

    const root = fixture.nativeElement as HTMLElement;
    const text = root.textContent ?? '';
    const componentCount =
      NAV.find((group) => group.title === 'Components')?.items.filter(
        (item) => item.path !== '/components',
      ).length ?? 0;

    expect(text).toContain(`Hyalo ${hyaloPackage.version}`);
    expect(text).not.toContain('Hyalo 0.4');
    expect(text).toContain(`${componentCount} calm, glassy components`);
    expect(text).not.toContain('small set');

    expect(text).toContain('ng add @hyalo/angular');
    expect(text).toContain('npm install @hyalo/angular @angular/cdk @angular/aria');
    for (const overlay of [
      'select.css',
      'popover.css',
      'dialog.css',
      'toast.css',
      'rich-text.css',
    ]) {
      expect(text).toContain(overlay);
    }

    const codeBlocks = [...root.querySelectorAll('hy-code-block')];
    expect(codeBlocks.length).toBe(5);
    expect(root.querySelectorAll('pre').length).toBe(codeBlocks.length);
    for (const block of codeBlocks) {
      expect(block.querySelector('hy-copy')).not.toBeNull();
      expect((block.querySelector('pre') as HTMLElement | null)?.tabIndex).toBe(0);
    }

    const nextStepHrefs = [
      ...root.querySelectorAll<HTMLAnchorElement>('.next-steps a[hyCardLink]'),
    ].map((anchor) => anchor.getAttribute('href'));
    expect(nextStepHrefs).toEqual(['/foundations', '/theming', '/blocks', '/components']);

    fixture.destroy();
  });
});

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findDocsLinkProblems } from './check-docs-links.mjs';

describe('check-docs-links', () => {
  it('flags root-relative href and actionHref in templates', () => {
    const html = [
      '<a href="/dashboard">Demo</a>',
      '<hy-hero-block actionHref="/components/lightbox" />',
      '<a [href]="\'/components\'">Components</a>',
      '<a routerLink="/dashboard">Good</a>',
      '<a href="https://github.com/HamedRsl/Hyalo">External</a>',
      '<a href="./">Base root</a>',
      '<a [href]="homeHref">Home</a>',
    ].join('\n');
    const problems = findDocsLinkProblems(html, 'page.html');
    assert.equal(problems.length, 3);
  });

  it('flags root-relative href properties in TypeScript data arrays while allowing code strings', () => {
    const ts = [
      "const items = [{ label: 'Docs', href: '/components' }];",
      "const ok = [{ label: 'Docs', href: 'components' }];",
      "const root = [{ label: 'Workspace', href: './' }];",
      'const snippet = \'<hy-hero-block actionHref="/start"><a href="/learn">Learn</a></hy-hero-block>\';',
    ].join('\n');
    const problems = findDocsLinkProblems(ts, 'page.ts');
    assert.equal(problems.length, 1);
  });
});

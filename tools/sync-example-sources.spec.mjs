import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import ts from 'typescript';

// Run the real generator in an isolated fixture, never alter the live pages.
test('copyable examples preserve local data contracts and helpers', () => {
  const root = mkdtempSync(join(tmpdir(), 'hyalo-example-source-'));
  try {
    const pages = join(root, 'projects/docs/src/app/pages');
    mkdirSync(pages, { recursive: true });
    writeFileSync(join(root, 'projects/docs/src/styles.css'), '');
    writeFileSync(
      join(pages, 'fixture.html'),
      '<docs-example><section class="fixture"><p>{{ label(item) }}</p><a>Link</a><textarea></textarea></section></docs-example>' +
        '<docs-example><a routerLink="/second">Second demo link</a></docs-example>' +
        '<a routerLink="/outside">Documentation link outside of both demos</a>',
    );
    writeFileSync(
      join(pages, 'fixture.css'),
      '.fixture :is(a, button, textarea):focus-visible { outline: 2px solid purple; }',
    );
    writeFileSync(
      join(pages, 'fixture.ts'),
      `
import { Component, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
interface Item { readonly name: string; }
type State = 'idle' | 'error';
const initialItem: Item = { name: 'Sample' };
function itemLabel(item: Item): string { return item.name; }
@Component({ imports: [RouterLink], templateUrl: './fixture.html', styleUrl: './fixture.css' })
export default class Page {
  readonly item: Item = initialItem;
  readonly state: State = 'idle';
  readonly label = itemLabel;
}
`,
    );
    const result = spawnSync(process.execPath, [resolve('tools/sync-example-sources.mjs')], {
      cwd: root,
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stderr);
    const generated = readFileSync(join(pages, 'examples/fixture.ts'), 'utf8');
    for (const declaration of [
      'interface Item',
      'type State',
      'const initialItem',
      'function itemLabel',
    ]) {
      assert.ok(generated.includes(declaration), `Missing ${declaration} in copyable TypeScript`);
    }
    assert.ok(generated.includes(':is(a, button, textarea):focus-visible'));
    const source = ts.createSourceFile('generated.ts', generated, ts.ScriptTarget.Latest, true);
    const declaration = source.statements[0].declarationList.declarations[0];
    const snippets = declaration.initializer.expression.elements;
    const typescript = (snippet) =>
      snippet.properties.find((item) => item.name.text === 'ts').initializer.text;
    const [withoutRouterLink, withRouterLink] = snippets.map(typescript);
    assert.doesNotMatch(withoutRouterLink, /RouterLink/u);
    assert.match(withRouterLink, /imports: \[RouterLink\]/u);
    assert.match(withRouterLink, /from '@angular\/router'/u);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

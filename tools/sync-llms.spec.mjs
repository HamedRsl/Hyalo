import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';

// Run the real generator in an isolated fixture, never alter the live llms.txt.
test('llms.txt lists docs pages and entry points, marks previews and catches drift', () => {
  const root = mkdtempSync(join(tmpdir(), 'hyalo-llms-'));
  const write = (file, text) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  };
  const run = (...args) =>
    spawnSync(process.execPath, [resolve('tools/sync-llms.mjs'), ...args], {
      cwd: root,
      encoding: 'utf8',
    });
  try {
    write(
      'projects/hyalo/package.json',
      JSON.stringify({ name: '@hyalo/angular', description: 'Glass.' }),
    );
    for (const entry of ['button', 'chat']) write(`projects/hyalo/${entry}/ng-package.json`, '{}');
    write(
      'projects/hyalo/button/public-api.ts',
      `export * from './button';
export declare const ɵinternal: number;`,
    );
    write(
      'projects/hyalo/button/button.ts',
      `export declare class HyButton {}
export interface HyButtonOptions { size: string }
export declare function provideHyButtons(): void;`,
    );
    write('projects/hyalo/chat/public-api.ts', 'export declare class HyChat {}');
    write(
      'projects/docs/src/app/nav.ts',
      `export interface NavItem { readonly path: string; readonly label: string }
export const PREVIEW_PATHS: readonly string[] = ['/components/chat'];
export const NAV = [
  { title: 'Start', items: [{ path: '/', label: 'Introduction' }, { path: '/theming', label: 'Theming' }] },
  { title: 'Components', items: [{ path: '/components/button', label: 'Button' }] },
];`,
    );

    mkdirSync(join(root, 'projects/docs/public'));

    assert.equal(run('--check').status, 1, 'a missing llms.txt fails the check');
    const generate = run();
    assert.equal(generate.status, 0, generate.stderr);
    const check = run('--check');
    assert.equal(check.status, 0, check.stderr);

    const lines = readFileSync(join(root, 'projects/docs/public/llms.txt'), 'utf8').split('\n');
    for (const line of [
      '> Glass.',
      '- [@hyalo/angular on npm](https://www.npmjs.com/package/@hyalo/angular): ' +
        'run `ng add @hyalo/angular`, or install it and add ' +
        '`node_modules/@hyalo/angular/styles/hyalo.css` before the app stylesheet.',
      '- [Introduction](./)',
      '- [Theming](theming)',
      '- [Button](components/button)',
      '- `@hyalo/angular/button`: HyButton, provideHyButtons',
      '- `@hyalo/angular/chat` (preview): HyChat',
    ])
      assert.ok(lines.includes(line), `Missing ${line}`);

    write('projects/hyalo/chat/public-api.ts', 'export declare class HyChatRoom {}');
    assert.match(run('--check').stderr, /Stale projects\/docs\/public\/llms\.txt/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

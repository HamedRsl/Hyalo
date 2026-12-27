import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';

// Run the real generator in an isolated fixture, never alter the live llms.txt.
const withFixture = (body) => {
  const root = mkdtempSync(join(tmpdir(), 'hyalo-llms-'));
  const write = (file, text) => {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), text);
  };
  const entry = (path, source) => {
    write(`projects/hyalo/${path}/ng-package.json`, '{ "lib": { "entryFile": "public-api.ts" } }');
    write(`projects/hyalo/${path}/public-api.ts`, source);
  };
  const run = (...args) =>
    spawnSync(process.execPath, [resolve('tools/sync-llms.mjs'), ...args], {
      cwd: root,
      encoding: 'utf8',
      // A generator that never ends fails the test instead of hanging the run.
      timeout: 60_000,
    });
  const lines = () => readFileSync(join(root, 'projects/docs/public/llms.txt'), 'utf8').split('\n');
  try {
    write(
      'projects/hyalo/package.json',
      JSON.stringify({ name: '@hyalo/angular', description: 'Glass.' }),
    );
    write('projects/hyalo/ng-package.json', '{ "dest": "dist" }');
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
    body({ write, entry, run, lines });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

test('llms.txt lists docs pages and entry points, marks previews and catches drift', () =>
  withFixture(({ write, entry, run, lines }) => {
    entry(
      'button',
      `export * from './button';
export declare const ɵinternal: number;`,
    );
    write(
      'projects/hyalo/button/button.ts',
      `export declare class HyButton {}
export interface HyButtonOptions { size: string }
export declare function provideHyButtons(): void;`,
    );
    entry('chat', 'export declare class HyChat {}');

    assert.equal(run('--check').status, 1, 'a missing llms.txt fails the check');
    const generate = run();
    assert.equal(generate.status, 0, generate.stderr);
    const check = run('--check');
    assert.equal(check.status, 0, check.stderr);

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
      assert.ok(lines().includes(line), `Missing ${line}`);

    write('projects/hyalo/chat/public-api.ts', 'export declare class HyChatRoom {}');
    assert.match(run('--check').stderr, /Stale projects\/docs\/public\/llms\.txt/);
  }));

test('type-only exports are not listed as runtime imports, even through a barrel', () =>
  withFixture(({ write, entry, run, lines }) => {
    entry('chat', 'export declare class HyChat {}');
    write('projects/hyalo/thing/thing.ts', 'export declare class HyThing {}');
    write('projects/hyalo/thing/value.ts', 'export declare class HyValue {}');
    entry(
      'thing',
      `export type { HyThing } from './thing';
export { HyValue } from './value';`,
    );
    entry(
      'other',
      `declare class HyOther {}
declare class HyLocal {}
declare class HyKept {}
export { type HyOther, HyKept };
export type { HyLocal };`,
    );
    // The chain entry reaches the class through a barrel whose links are type-only, and also
    // re-exports it at runtime, which must still be listed.
    write(
      'projects/hyalo/chain/barrel.ts',
      `import type { HyThing as HyImported } from '../thing/thing';
export type { HyThing as HyChained } from '../thing/thing';
export { HyImported };
export { HyValue } from '../thing/value';`,
    );
    entry(
      'chain',
      `export * from './barrel';
export { HyChained as HyRelinked, HyImported as HyReimported } from './barrel';
export { HyThing } from '../thing/thing';`,
    );

    const generate = run();
    assert.equal(generate.status, 0, generate.stderr);
    assert.deepEqual(
      lines().filter((line) => line.startsWith('- `@hyalo/angular/')),
      [
        '- `@hyalo/angular/chain`: HyThing, HyValue',
        '- `@hyalo/angular/chat` (preview): HyChat',
        '- `@hyalo/angular/other`: HyKept',
        '- `@hyalo/angular/thing`: HyValue',
      ],
      'type-only names are left out, runtime re-exports of the same class stay',
    );
  }));

test('a circular re-export stops the generator with a clear error', () =>
  withFixture(({ write, entry, run }) => {
    entry('chat', 'export declare class HyChat {}');
    write('projects/hyalo/loop/b.ts', `export { HyLoop } from './public-api';`);
    entry('loop', `export { HyLoop } from './b';`);
    const circular = run();
    assert.notEqual(circular.status, 0);
    assert.equal(circular.signal, null, 'the generator ends instead of looping');
    assert.match(circular.stderr, /Circular re-export of HyLoop/);
  }));

test('an export type star is refused, because its names cannot be told apart from values', () =>
  withFixture(({ write, entry, run }) => {
    entry('chat', 'export declare class HyChat {}');
    write('projects/hyalo/star/types.ts', 'export declare class HyStar {}');
    entry(
      'star',
      `export type * from './types';
export declare class HyShown {}`,
    );
    const star = run();
    assert.notEqual(star.status, 0);
    assert.match(star.stderr, /export type \*` is not supported/);
  }));

test('nested entry points are listed by full subpath, like ng-packagr discovers them', () =>
  withFixture(({ write, entry, run, lines }) => {
    entry('chat', 'export declare class HyChat {}');
    entry('select', 'export declare class HySelect {}');
    entry('select/testing', 'export declare class HySelectHarness {}');
    // ng-packagr reads ng-package.json leniently: a BOM, comments and trailing commas are fine.
    write(
      'projects/hyalo/select/testing/ng-package.json',
      '\uFEFF{\n  // harness entry\n  "lib": { "entryFile": "public-api.ts", },\n}',
    );
    entry('select-panel', 'export declare class HySelectPanel {}');
    // Not entry points: third-party packages, the build output and dot folders.
    entry('node_modules/vendor', 'export declare class Vendor {}');
    entry('dist/select', 'export declare class Built {}');
    entry('.cache/select', 'export declare class Cached {}');

    const generate = run();
    assert.equal(generate.status, 0, generate.stderr);
    assert.deepEqual(
      lines().filter((line) => line.startsWith('- `@hyalo/angular/')),
      [
        '- `@hyalo/angular/chat` (preview): HyChat',
        '- `@hyalo/angular/select`: HySelect',
        '- `@hyalo/angular/select/testing`: HySelectHarness',
        '- `@hyalo/angular/select-panel`: HySelectPanel',
      ],
      'nested entries follow their parent, and excluded folders are skipped',
    );

    write('projects/hyalo/select/testing/public-api.ts', 'export declare class HyOptionHarness {}');
    assert.match(run('--check').stderr, /Stale projects\/docs\/public\/llms\.txt/);
  }));

test('only flags entry points whose runtime exports are all deprecated', () =>
  withFixture(({ entry, run, lines }) => {
    entry('chat', 'export declare class HyChat {}');
    entry('old', '/** @deprecated Use HyNew. */\nexport declare class HyOld {}');
    entry('mixed', "export { HyOld } from '@hyalo/angular/old';\nexport declare class HyNew {}");
    assert.equal(run().status, 0);
    assert.ok(lines().includes('- `@hyalo/angular/old` (deprecated): HyOld'));
    assert.ok(lines().includes('- `@hyalo/angular/mixed`: HyNew, HyOld'));
  }));

test('leaves out an entry point whose exports are all internal', () =>
  withFixture(({ entry, run, lines }) => {
    entry('chat', 'export declare class HyChat {}');
    entry('lazy-select', 'export declare class ɵHyLazySelect {}');
    const generate = run();
    assert.equal(generate.status, 0, generate.stderr);
    assert.ok(!lines().some((line) => line.includes('lazy-select')));
  }));

test('refuses an entry point that exports only types', () =>
  withFixture(({ entry, run }) => {
    entry('chat', 'export interface HyChatMessage { text: string }');
    const generate = run();
    assert.equal(generate.status, 1);
    assert.match(generate.stderr, /No value exports found for .*\/chat/);
  }));

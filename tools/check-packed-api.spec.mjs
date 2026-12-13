import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';

test('packed API tracks named exports, public declarations, and exact wildcard targets', (t) => {
  const script = resolve('tools/check-packed-api.mjs');
  const root = mkdtempSync(join(tmpdir(), 'hyalo-packed-api-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));

  const write = (file, contents = '') => {
    const path = join(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents);
  };
  mkdirSync(join(root, 'docs'));

  const exports = {
    './styles/palettes/*': { default: './styles/palettes/*' },
    './styles/repeated/*': { default: './repeat/*/1-*.css' },
  };
  for (const name of ['chat', 'notification-center', 'keypad']) {
    exports[`./${name}`] = { types: `./${name}.d.ts`, default: `./${name}.mjs` };
    write(`dist/hyalo/${name}.d.ts`, `export declare class ${name.replaceAll('-', '')} {}`);
    write(`dist/hyalo/${name}.mjs`);
  }
  write(
    'dist/hyalo/package.json',
    JSON.stringify({ name: '@hyalo/angular', version: '0.0.0', exports }),
  );
  write('dist/hyalo/styles/palettes/sun.css');
  write('dist/hyalo/styles/palettes/nested/moon.css');
  write('dist/hyalo/repeat/name/1-name.css');
  write('dist/hyalo/repeat/name/1-other.css');

  const run = (...args) =>
    spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: 'utf8' });
  const chat = 'export declare class chat { protected renderRow(): void; }';
  write('dist/hyalo/chat.d.ts', `${chat} export { chat as LegacyChat };`);
  const generated = run('--write');
  assert.equal(generated.status, 0, generated.stderr);
  const api = JSON.parse(readFileSync(join(root, 'docs/packed-api.json'), 'utf8'));
  assert.deepEqual(api['./styles/palettes/*'].wildcardPaths, {
    default: ['styles/palettes/nested/moon.css', 'styles/palettes/sun.css'],
  });
  assert.deepEqual(api['./styles/repeated/*'].wildcardPaths, {
    default: ['repeat/name/1-name.css'],
  });

  write('docs/packed-api.json', JSON.stringify(api));
  write(
    'dist/hyalo/chat.d.ts',
    'export declare class chat { private cache; #private; protected renderCell(): void; } export { chat as LegacyChat };',
  );
  const unchanged = run();
  assert.equal(unchanged.status, 0, unchanged.stderr);

  write(
    'dist/hyalo/chat.d.ts',
    'export declare class chat { next(): void; } export { chat as LegacyChat };',
  );
  const publicChange = run();
  assert.equal(publicChange.status, 1, publicChange.stderr);
  assert.match(publicChange.stderr, /changed declaration: chat/u);

  write('dist/hyalo/chat.d.ts', `${chat} export { chat as CurrentChat };`);
  const aliasChange = run();
  assert.equal(aliasChange.status, 1, aliasChange.stderr);
  assert.match(aliasChange.stderr, /removed export: LegacyChat/u);
  assert.match(aliasChange.stderr, /added export: CurrentChat/u);
  assert.doesNotMatch(aliasChange.stderr, /changed declaration: chat/u);

  write(
    'dist/hyalo/chat.d.ts',
    'export declare class chat { protected constructor(value: number); } export { chat as LegacyChat };',
  );
  const constructorChange = run();
  assert.equal(constructorChange.status, 1, constructorChange.stderr);
  assert.match(constructorChange.stderr, /changed declaration: chat/u);

  write('dist/hyalo/chat.d.ts', `${chat} export { chat as LegacyChat };`);

  rmSync(join(root, 'dist/hyalo/styles/palettes/sun.css'));
  const removed = run();
  assert.equal(removed.status, 1, removed.stderr);
  assert.match(removed.stderr, /Packed API changed: \.\/styles\/palettes\/\*/u);

  write('dist/hyalo/styles/palettes/sun.css');
  write('dist/hyalo/styles/palettes/star.css');
  const added = run();
  assert.equal(added.status, 1, added.stderr);
  assert.match(added.stderr, /Packed API changed: \.\/styles\/palettes\/\*/u);
});

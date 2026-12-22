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
  // Angular's declaration metadata maps class keys to template aliases, but
  // only the protected fields themselves carry these binding types.
  const bindings = `
    export declare class Transfer {
      protected readonly confirmed: ModelSignal<boolean>;
      static ɵcmp: i0.ɵɵComponentDeclaration<Transfer, 'transfer-block', never,
        { "confirmed": { alias: "confirmed"; required: false; isSignal: true } },
        { "confirmed": "confirmedChange" }, never, never, true, never>;
    }
    export declare class Label {
      protected label: InputSignal<string>;
      protected caption: string;
      static ɵdir: i0.ɵɵDirectiveDeclaration<Label, '[label]', never,
        { "label": { alias: "caption"; required: false } }, {}, never, never, true, never>;
    }
    export declare class Action {
      protected selected: OutputEmitterRef<number>;
      protected confirmed: boolean;
      static ɵcmp: i0.ɵɵComponentDeclaration<Action, 'user-action', never,
        {}, { "selected": "choose" }, never, never, true, never>;
    }
  `;
  const abstract =
    'export declare abstract class extension { protected abstract resize(width: number): void; }';
  write('dist/hyalo/notification-center.d.ts', abstract);
  write('dist/hyalo/keypad.d.ts', bindings);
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
  write(
    'dist/hyalo/keypad.d.ts',
    bindings
      .replace('caption: string', 'detail: string')
      .replace('confirmed: boolean', 'done: boolean'),
  );
  const unchanged = run();
  assert.equal(unchanged.status, 0, unchanged.stderr);

  write(
    'dist/hyalo/chat.d.ts',
    'export declare class chat { next(): void; } export { chat as LegacyChat };',
  );
  write('dist/hyalo/notification-center.d.ts', abstract.replace('width: number', 'width: string'));
  const abstractChange = run();
  assert.equal(abstractChange.status, 1, abstractChange.stderr);
  assert.match(abstractChange.stderr, /changed declaration: extension/u);
  write('dist/hyalo/notification-center.d.ts', abstract);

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
  write(
    'dist/hyalo/keypad.d.ts',
    bindings
      .replace('ModelSignal<boolean>', 'ModelSignal<string>')
      .replace('InputSignal<string>', 'InputSignal<number>')
      .replace('OutputEmitterRef<number>', 'OutputEmitterRef<string>'),
  );
  const bindingChange = run();
  assert.equal(bindingChange.status, 1, bindingChange.stderr);
  for (const name of ['Transfer', 'Label', 'Action']) {
    assert.match(bindingChange.stderr, new RegExp(`changed declaration: ${name}`, 'u'));
  }
  write('dist/hyalo/keypad.d.ts', bindings);

  write('dist/hyalo/chat.d.ts', `${chat} export { Transfer as LegacyChat } from './keypad';`);
  const retarget = run();
  assert.equal(retarget.status, 1, retarget.stderr);
  assert.match(retarget.stderr, /changed declaration: export LegacyChat/u);
  assert.doesNotMatch(retarget.stderr, /(?:added|removed) export: LegacyChat/u);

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

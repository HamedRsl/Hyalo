import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectPlainTabsBundle } from './check-plain-tabs-bundle.mjs';

const fixture = (kind = 'dynamic-import') => ({
  outputs: {
    'main.js': {
      entryPoint: 'src/plain-tabs-main.ts',
      imports: [
        { path: 'shared.js', kind: 'import-statement' },
        { path: 'router.js', kind },
      ],
      inputs: {
        'node_modules/@hyalo/angular/fesm2022/hyalo-angular-tabs.mjs': { bytesInOutput: 19 },
      },
    },
    'shared.js': { inputs: {} },
    'router.js': {
      inputs: { 'node_modules/@angular/router/fesm2022/router.mjs': { bytesInOutput: 23 } },
    },
  },
});
test('plain tabs remain initial while Router is deferred', () =>
  assert.deepEqual(inspectPlainTabsBundle(fixture()), {
    initialRouter: 0,
    totalRouter: 23,
    initialTabs: 19,
  }));
test('static Router in the emitted graph is detected', () =>
  assert.equal(inspectPlainTabsBundle(fixture('import-statement')).initialRouter, 23));
test('Router hidden in the shared initial chunk is detected', () => {
  const value = fixture();
  value.outputs['shared.js'].inputs = {
    'node_modules/@angular/router/fesm2022/router.mjs': { bytesInOutput: 7 },
  };
  assert.equal(inspectPlainTabsBundle(value).initialRouter, 7);
});
test('missing build entry fails rather than passing empty metadata', () =>
  assert.throws(() => inspectPlainTabsBundle({ outputs: {} })));

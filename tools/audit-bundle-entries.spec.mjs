import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dependencyPackage,
  graphClosure,
  moduleEdges,
  verifyEntryMatrix,
} from './audit-bundle-entries.mjs';
import {
  checkConsumerReport,
  compareBaseline,
  fixtures,
  initialOutputPaths,
  reachableOutputPaths,
} from './check-bundle-regressions.mjs';

test('literal imports distinguish types, side effects, re-exports and dynamic calls', () => {
  const edges = moduleEdges(
    "import type { Foo } from 'type-only';\nimport { type Bar } from 'named-type';\nimport { A, type B } from 'mixed';\nimport 'bare';\nexport type { Q } from 'export-type';\nexport * from './shared';\nconst load = () => import('dynamic');\nconst nonliteral = () => import(name);",
    'fixture.ts',
  );
  assert.deepEqual(
    edges.map(({ kind, specifier, line }) => [kind, specifier, line]),
    [
      ['type', 'type-only', 1],
      ['type', 'named-type', 2],
      ['static', 'mixed', 3],
      ['bare', 'bare', 4],
      ['type', 'export-type', 5],
      ['static', './shared', 6],
      ['dynamic', 'dynamic', 7],
      ['nonliteral-dynamic', null, 8],
    ],
  );
  assert.equal(dependencyPackage('@angular/cdk/overlay'), '@angular/cdk');
  assert.equal(dependencyPackage('chart.js/auto'), 'chart.js');
});

test('static closure excludes deferred imports and deduplicates cycles/shared files', () => {
  const edges = {
    start: [
      { kind: 'static', target: 'shared' },
      { kind: 'dynamic', target: 'lazy' },
      { kind: 'type', specifier: 'types' },
    ],
    shared: [
      { kind: 'static', target: 'start' },
      { kind: 'static', specifier: '@angular/core' },
    ],
    lazy: [
      { kind: 'static', target: 'shared' },
      { kind: 'static', specifier: 'chart.js/auto' },
    ],
  };
  assert.deepEqual(
    graphClosure('start', (file) => edges[file], new Set(['static', 'bare'])),
    {
      files: ['shared', 'start'],
      external: ['@angular/core'],
    },
  );
  assert.deepEqual(
    graphClosure('start', (file) => edges[file], new Set(['static', 'bare', 'dynamic'])),
    {
      files: ['lazy', 'shared', 'start'],
      external: ['@angular/core', 'chart.js/auto'],
    },
  );
});

test('entry matrix rejects unknown eager optional engines and undeclared peers', () => {
  const basic = { initial: { externalImports: [], entryPoints: ['./button'] } };
  const matrix = {
    entries: { './button': basic },
    sourceEntryPoints: ['./button'],
    sideEffects: ['*.css'],
    undeclaredRuntimePackages: [],
    dependencies: {
      '@angular/core': { peerRange: '^22' },
      '@angular/router': { peerRange: '^22', optionalPeer: true },
      'chart.js': { optionalPeer: true },
    },
  };
  assert.deepEqual(verifyEntryMatrix(matrix), []);
  assert.match(
    verifyEntryMatrix({ ...matrix, undeclaredRuntimePackages: ['new-engine'] }).join(' '),
    /Undeclared runtime packages/,
  );
  assert.match(
    verifyEntryMatrix({
      ...matrix,
      entries: {
        './button': { initial: { externalImports: ['chart.js/auto'], entryPoints: ['./button'] } },
      },
    }).join(' '),
    /unexpected eager optional/,
  );
  assert.match(verifyEntryMatrix({ ...matrix, sideEffects: true }).join(' '), /CSS-only/);
});

test('output graph separates initial, reachable lazy, and orphan artifacts', () => {
  const outputs = {
    'out/main.js': {
      imports: [
        { path: 'out/shared.js', kind: 'import-statement' },
        { path: 'out/lazy.js', kind: 'dynamic-import' },
      ],
    },
    'out/shared.js': { imports: [] },
    'out/lazy.js': {
      imports: [
        { path: 'out/shared.js', kind: 'import-statement' },
        { path: 'out/nested.js', kind: 'dynamic-import' },
      ],
    },
    'out/nested.js': { imports: [] },
    'out/orphan.js': { imports: [] },
  };
  assert.deepEqual(
    [...initialOutputPaths(outputs, 'out/main.js')],
    ['out/main.js', 'out/shared.js'],
  );
  assert.deepEqual(
    [...reachableOutputPaths(outputs, 'out/main.js', true)],
    ['out/main.js', 'out/shared.js', 'out/lazy.js', 'out/nested.js'],
  );
});

test('consumer guard catches eager optional and Router leakage but not unreachable orphan files', () => {
  const report = {
    fixtures: Object.fromEntries(
      Object.entries(fixtures).map(([name, f]) => [
        name,
        {
          initial: { packages: f.eager ? { [f.eager]: 12 } : {} },
          deferred: { raw: f.deferred ? 12 : 0, packages: f.deferred ? { [f.deferred]: 12 } : {} },
          orphan: { raw: 100000, packages: { 'chart.js': 100000 } },
        },
      ]),
    ),
  };
  assert.deepEqual(checkConsumerReport(report), []);
  report.fixtures.button.initial.packages['@angular/router'] = 20;
  report.fixtures.button.initial.packages['chart.js'] = 20;
  assert.equal(checkConsumerReport(report).length, 2);
});

test('compressed budgets compare static closures, not lazy or orphan output', () => {
  const base = {
    angular: 'A',
    esbuild: 'B',
    fixtures: { sample: { initial: { gzip: 10000, brotli: 9000 } } },
  };
  const after = {
    ...base,
    fixtures: { sample: { initial: { gzip: 11000, brotli: 9000 }, deferred: { gzip: 500000 } } },
  };
  assert.deepEqual(compareBaseline(after, base), []);
  after.fixtures.sample.initial.gzip = 13000;
  assert.match(compareBaseline(after, base)[0], /initial gzip grew/);
  assert.match(compareBaseline({ ...after, angular: 'C' }, base)[0], /toolchain changed/);
});

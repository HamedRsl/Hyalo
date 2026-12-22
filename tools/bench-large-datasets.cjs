// Isolated source microbenchmarks, not browser frame timings.
// Run from the repository root: node tools/bench-large-datasets.cjs <base-commit>

const ts = require('typescript');
const cp = require('node:child_process');
const fs = require('node:fs');
const { performance } = require('node:perf_hooks');
const ref = process.argv[2];
if (!ref)
  throw new Error('Specify the baseline commit: node tools/bench-large-datasets.cjs <base-commit>');
const baseCommit = cp
  .execFileSync('git', ['rev-parse', '--verify', '--end-of-options', ref + '^{commit}'], {
    encoding: 'utf8',
  })
  .trim();
const old = (p) => cp.execFileSync('git', ['show', baseCommit + ':' + p], { encoding: 'utf8' });
const current = (p) => fs.readFileSync(p, 'utf8');
function section(text, from, to) {
  const source = ts.createSourceFile('fixture.ts', text, ts.ScriptTarget.Latest, true);
  for (const statement of source.statements) {
    if (!ts.isClassDeclaration(statement)) continue;
    const indexOf = (name) =>
      statement.members.findIndex(
        (member) => ts.isIdentifier(member.name ?? member) && member.name?.text === name,
      );
    const start = indexOf(from);
    const end = indexOf(to);
    if (start >= 0 && end > start) {
      return statement.members
        .slice(start, end)
        .map((member) => member.getText(source))
        .join('\n');
    }
  }
  throw new Error('Missing fixture members: ' + from + ', ' + to);
}
function compile(fields, dep) {
  const source = 'return class Test<T>{' + fields + '}';
  const js = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ESNext },
  }).outputText;
  return Function(...Object.keys(dep), js)(...Object.values(dep));
}
function median(values) {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}
(async () => {
  const { computed, signal } = await import('@angular/core');
  const base = { computed };
  const tree = 'projects/hyalo/tree/tree.ts';
  const model = current('projects/hyalo/tree/tree-model.ts');
  const flatten = Function(
    ts.transpileModule(model.replaceAll('export ', '') + '\nreturn flattenHyTree;', {
      compilerOptions: { target: ts.ScriptTarget.ESNext },
    }).outputText,
  )();
  const treeInputs = { ...base, normalizeSearch: (s) => s.toLowerCase(), flattenHyTree: flatten };
  const t = 'view';
  const beforeTree = compile(section(old(tree), t, 'errors'), treeInputs);
  const afterTree = compile(section(current(tree), t, 'errors'), treeInputs);
  const treeData = Array.from({ length: 14 }, (_, b) => {
    let n;
    for (let i = 279; i >= 0; i--)
      n = { label: 'Node ' + i, key: b * 280 + i, children: n ? [n] : [] };
    return n;
  });
  for (const [kind, C] of [
    ['baseline', beforeTree],
    ['updated', afterTree],
  ]) {
    const durations = [];
    for (let run = 0; run < 13; run++) {
      const inst = new C();
      Object.assign(inst, {
        filter: () => '',
        effectiveLocale: () => 'en',
        checkedKeys: () => [279, 559],
        selectedKeys: () => [],
        expandedKeys: () => [],
        busy: () => new Set(),
        failures: () => new Map(),
        prefix: 'test',
        resolved: () => treeData,
      });
      const t = performance.now();
      const value = inst.view();
      if (value.length !== 14 || !value[0].indeterminate) throw Error('tree result');
      if (run >= 3) durations.push(performance.now() - t);
    }
    console.log('Tree 3920 nodes ' + kind + ' median ms: ' + median(durations).toFixed(2));
  }
  const grid = 'projects/hyalo/data-grid/data-grid.ts';
  const beforeG = compile(section(old(grid), 'viewRows', 'rowTrack'), base);
  const afterG = compile(section(current(grid), 'formattedRows', 'rowTrack'), base);
  const rows = Array.from({ length: 10000 }, (_, i) => ({ id: i, name: 'entry ' + i }));
  for (const [kind, C] of [
    ['baseline', beforeG],
    ['updated', afterG],
  ]) {
    const durations = [];
    let observed;
    for (let run = 0; run < 8; run++) {
      const inst = new C(),
        selected = signal([]),
        width = signal(160);
      let calls = 0;
      const columns = [
        { id: 'a', header: 'A', cell: (r) => r.name, format: String },
        { id: 'b', header: 'B', cell: (r) => r.id, format: String },
        { id: 'c', header: 'C', cell: (r) => r.id, format: String },
        { id: 'd', header: 'D', cell: (r) => r.id, format: String },
      ].map((c) => ({
        ...c,
        format: (v) => {
          calls++;
          return c.format(v);
        },
      }));
      Object.assign(inst, {
        selected,
        orderedVisibleColumns: () => columns,
        visibleColumns: () => columns.map((c) => ({ ...c, width: width() })),
        effectiveLocale: () => 'en',
        selectionWidth: () => 48,
        headerPins: () => ({}),
        rowKey: () => (r) => r.id,
        rowLabel: () => (r) => r.name,
        rowMetadata: () => () => ({}),
        rowDisabled: () => () => false,
        expandedGroups: () => null,
        groupBy: () => [],
        columns: () => columns,
        pageData: () => rows,
      });
      if (inst.viewRows().length !== rows.length) throw Error('grid result');
      const t = performance.now();
      selected.set([0]);
      inst.viewRows();
      width.set(180);
      inst.viewRows();
      if (run >= 2) durations.push(performance.now() - t);
      observed = calls;
    }
    console.log(
      'Grid 10k x 4, select + resize ' +
        kind +
        ' median ms: ' +
        median(durations).toFixed(2) +
        '; formatter calls incl. mount: ' +
        observed,
    );
  }
  const table = 'projects/hyalo/table/table.ts';
  const beforeT = compile(section(old(table), 'rowWindow', 'allSelected'), base);
  const afterT = compile(section(current(table), 'rowWindow', 'allSelected'), base);
  for (const [kind, C] of [
    ['baseline', beforeT],
    ['updated', afterT],
  ]) {
    const durations = [];
    let observed;
    for (let run = 0; run < 13; run++) {
      const inst = new C(),
        scrollOffset = signal(0);
      let calls = 0;
      const cols = [
        {
          cell: (r) => {
            calls++;
            return r.name;
          },
        },
      ];
      Object.assign(inst, {
        pageRows: () => rows,
        virtual: () => true,
        rowHeight: () => 48,
        overscan: () => 0,
        viewportHeight: () => 480,
        initialCount: () => 10,
        frozenCount: () => 0,
        virtualPositions: () => undefined,
        scrollOffset,
        grouping: () => undefined,
        rowKey: () => (r) => r.id,
        rowLabel: () => (r) => r.name,
        rowSelectable: () => () => true,
        selectedSet: () => new Set(),
        orderedColumns: () => cols,
      });
      if (inst.view().length !== 10) throw Error('table result');
      const t = performance.now();
      for (let i = 1; i < 48; i++) {
        scrollOffset.set(i);
        inst.view();
      }
      if (run >= 3) durations.push(performance.now() - t);
      observed = calls;
    }
    console.log(
      'Table 10k, 47 scroll events within row ' +
        kind +
        ' median ms: ' +
        median(durations).toFixed(3) +
        '; cell calls incl. mount: ' +
        observed,
    );
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

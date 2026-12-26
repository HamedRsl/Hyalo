import {
  mkdtempSync,
  mkdirSync,
  symlinkSync,
  readFileSync,
  writeFileSync,
  rmSync,
  realpathSync,
} from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { build, version as esbuildVersion } from 'esbuild';
import { dependencyPackage } from './audit-bundle-entries.mjs';

const unix = (path) => path.replaceAll('\\', '/');
const OPTIONAL_ENGINE =
  /^(gsap|chart\.js|highlight\.js|jalaali-js|@fullcalendar\/[^/]+|@tiptap\/[^/]+|luxon)$/;
const use = (entry, symbol) => ({
  contents:
    'import { ' +
    symbol +
    " } from '@hyalo/angular/" +
    entry +
    "'; globalThis.hyaloProbe = " +
    symbol +
    ';',
});
export const fixtures = {
  empty: { contents: 'globalThis.hyaloProbe = 1;' },
  'angular-only': {
    contents:
      "import { Component, signal } from '@angular/core'; globalThis.hyaloProbe = [Component, signal];",
  },
  'unused-imports': {
    contents: [
      "import '@hyalo/angular/button';",
      "import '@hyalo/angular/chart';",
      "import '@hyalo/angular/scheduler';",
      "import '@hyalo/angular/rich-text';",
      "import '@hyalo/angular/dates-jalali';",
      'globalThis.hyaloProbe = 1;',
    ].join('\n'),
    unused: true,
  },
  core: use('core', 'provideHyalo'),
  button: use('button', 'HyButton'),
  icon: use('icon', 'HyIcon'),
  select: use('select', 'HySelect'),
  input: use('field', 'HyInput'),
  pagination: { ...use('pagination', 'HyPagination'), deferredSelect: true },
  kanban: { ...use('kanban', 'HyKanban'), deferredSelect: true },
  sparkline: use('sparkline', 'HySparkline'),
  gregorian: use('dates-gregorian', 'HyDatePicker'),
  'date-time-picker': use('date-time-picker', 'HyDateTimePicker'),
  'data-grid': use('data-grid', 'HyDataGrid'),
  tabs: { ...use('tabs', 'HyTabs'), router: true },
  // Partial Ivy (before the Angular linker) can retain compatibility metadata.
  // The actual Angular CLI plain-tabs-size fixture enforces zero emitted Router.
  'plain-tabs': { ...use('tabs', 'HY_PLAIN_TABS'), router: true },
  breadcrumb: { ...use('breadcrumb', 'HyBreadcrumb'), router: true },
  'navigation-menu': { ...use('navigation-menu', 'HyNavigationMenu'), router: true },
  sidebar: { ...use('sidebar', 'HySidebarGroups'), router: true },
  chart: { ...use('chart', 'HyChart'), deferred: 'chart.js' },
  'code-block': { ...use('code-block', 'HyCodeBlock'), deferred: 'highlight.js' },
  scheduler: {
    ...use('scheduler', 'HyScheduler'),
    deferred: '@fullcalendar/core',
    deferredSelect: true,
  },
  'rich-text': { ...use('rich-text', 'HyRichText'), deferred: '@tiptap/core' },
  jalali: { ...use('dates-jalali', 'HyJalaliDateAdapter'), eager: 'jalaali-js' },
};

/** Follow only static output-to-output edges. Shared chunks count once; dynamic imports stay deferred. */
export function reachableOutputPaths(outputs, entry, includeDynamic = false) {
  const keys = new Map(Object.keys(outputs).map((key) => [unix(key), key]));
  const queue = [entry];
  const visited = new Set(queue);
  for (const file of queue) {
    for (const dependency of outputs[file].imports) {
      if (dependency.external || (!includeDynamic && dependency.kind === 'dynamic-import'))
        continue;
      const direct = keys.get(unix(dependency.path));
      const sibling = keys.get(unix(join(dirname(file), dependency.path)));
      const target = direct ?? sibling;
      if (!target) throw new Error('Unresolved static output: ' + file + ': ' + dependency.path);
      if (!visited.has(target)) {
        visited.add(target);
        queue.push(target);
      }
    }
  }
  return visited;
}

export function initialOutputPaths(outputs, entry) {
  return reachableOutputPaths(outputs, entry);
}

function sourcePackage(file, root, dist) {
  const path = unix(file);
  const absolute = unix(resolve(root, file));
  if (absolute.startsWith(unix(dist) + '/')) return '@hyalo/angular';
  if (/(?:^|\/)dist\/hyalo\//.test(path)) return '@hyalo/angular';
  const marker = 'node_modules/';
  const index = path.lastIndexOf(marker);
  return index < 0 ? '<fixture>' : dependencyPackage(path.slice(index + marker.length));
}
function measure(files, outputFiles, metadata, root, dist) {
  const bytes = { raw: 0, gzip: 0, brotli: 0 };
  const packages = {};
  for (const name of files) {
    const file = outputFiles.find((item) => resolve(item.path) === resolve(root, name));
    if (!file) throw new Error('Missing emitted file: ' + name);
    bytes.raw += file.contents.byteLength;
    bytes.gzip += gzipSync(file.contents).byteLength;
    bytes.brotli += brotliCompressSync(file.contents).byteLength;
    for (const [source, info] of Object.entries(metadata[name].inputs)) {
      if (!info.bytesInOutput) continue;
      const dependency = sourcePackage(source, root, dist);
      packages[dependency] = (packages[dependency] ?? 0) + info.bytesInOutput;
    }
  }
  return { ...bytes, files: [...files].sort(), packages };
}

export function checkConsumerReport(report) {
  const failures = [];
  for (const [name, fixture] of Object.entries(fixtures)) {
    const result = report.fixtures[name];
    if (!result) {
      failures.push('Missing fixture: ' + name);
      continue;
    }
    const eagerEngines = Object.keys(result.initial.packages).filter((key) =>
      OPTIONAL_ENGINE.test(key),
    );
    if (eagerEngines.some((key) => key !== fixture.eager))
      failures.push(name + ': eager optional engine ' + eagerEngines.join(', '));
    if (fixture.eager && !eagerEngines.includes(fixture.eager))
      failures.push(name + ': intended eager engine absent: ' + fixture.eager);
    if (fixture.deferred && !result.deferred.packages[fixture.deferred])
      failures.push(name + ': deferred engine absent: ' + fixture.deferred);
    // Select is the only user of Angular Aria in these components.
    if (fixture.deferredSelect && result.initial.packages['@angular/aria'])
      failures.push(name + ': Select is in the initial graph instead of its deferred chunk');
    if (!fixture.router && result.initial.packages['@angular/router'])
      failures.push(name + ': unexpected Router in initial graph');
    if (
      fixture.unused &&
      (result.initial.packages['@hyalo/angular'] || result.deferred.raw > 0 || eagerEngines.length)
    )
      failures.push(name + ': unused/side-effect-safe library imports retained code');
  }
  return failures;
}

/** Regression tolerance compares the same fixture and compressed static closure, not all lazy files. */
export function compareBaseline(report, baseline, percentage = 0.08, minimum = 2048) {
  const failures = [];
  if (report.esbuild !== baseline.esbuild || report.angular !== baseline.angular)
    failures.push('Consumer toolchain changed; consciously regenerate the comparable baseline.');
  for (const [name, before] of Object.entries(baseline.fixtures)) {
    const after = report.fixtures[name];
    if (!after) {
      failures.push('Baseline fixture missing: ' + name);
      continue;
    }
    for (const key of ['gzip', 'brotli']) {
      const allowed =
        before.initial[key] + Math.max(minimum, Math.ceil(before.initial[key] * percentage));
      if (after.initial[key] > allowed)
        failures.push(
          name +
            ': initial ' +
            key +
            ' grew from ' +
            before.initial[key] +
            ' to ' +
            after.initial[key] +
            ' bytes (limit ' +
            allowed +
            ')',
        );
    }
  }
  return failures;
}

async function main() {
  const { values } = parseArgs({
    options: {
      dist: { type: 'string' },
      out: { type: 'string' },
      baseline: { type: 'string' },
      check: { type: 'boolean' },
    },
  });
  const root = resolve('.');
  const dist = resolve(values.dist ?? 'dist/hyalo');
  // A real package-shaped consumer uses the distributed exports and sideEffects metadata,
  // rather than a custom resolution plugin that could inadvertently override them.
  const consumer = mkdtempSync(join(root, '.hyalo-bundle-probe-'));
  const scope = join(consumer, 'node_modules', '@hyalo');
  mkdirSync(scope, { recursive: true });
  symlinkSync(dist, join(scope, 'angular'), process.platform === 'win32' ? 'junction' : 'dir');
  const report = {
    schema: 1,
    esbuild: esbuildVersion,
    angular: JSON.parse(readFileSync(join(root, 'node_modules/@angular/core/package.json'), 'utf8'))
      .version,
    package: JSON.parse(readFileSync(join(dist, 'package.json'), 'utf8')).version,
    method:
      'esbuild browser ESM, minified, splitting, Angular partial-Ivy package (no Angular linker), per-output gzip/Brotli; static closure only is initial; deferred is reachable via dynamic edges; orphan output is emitted but unreachable from the fixture',
    fixtures: {},
  };
  try {
    for (const [name, fixture] of Object.entries(fixtures)) {
      const bundle = await build({
        absWorkingDir: root,
        stdin: {
          contents: fixture.contents,
          resolveDir: consumer,
          sourcefile: 'fixture.ts',
          loader: 'ts',
        },
        bundle: true,
        splitting: true,
        minify: true,
        format: 'esm',
        platform: 'browser',
        // No monorepo tsconfig path aliases may replace packaged internal imports.
        tsconfigRaw: { compilerOptions: {} },
        target: 'chrome120',
        outdir: join(consumer, 'out'),
        define: { ngDevMode: 'false' },
        write: false,
        metafile: true,
        logLevel: 'silent',
      });
      const metadata = bundle.metafile.outputs;
      if (
        Object.keys(bundle.metafile.inputs).some((file) =>
          /(?:^|\/)projects\/hyalo\//.test(unix(file)),
        )
      )
        throw new Error('Unexpected source alias in packed consumer: ' + name);
      const entry = Object.keys(metadata).find((key) =>
        unix(metadata[key].entryPoint ?? '').endsWith('fixture.ts'),
      );
      if (!entry) throw new Error('Missing emitted fixture entry: ' + name);
      const initial = initialOutputPaths(metadata, entry);
      const reachable = reachableOutputPaths(metadata, entry, true);
      const deferred = Object.keys(metadata).filter(
        (file) => reachable.has(file) && !initial.has(file),
      );
      const orphan = Object.keys(metadata).filter((file) => !reachable.has(file));
      const initialStats = measure(initial, bundle.outputFiles, metadata, root, dist);
      const deferredStats = measure(deferred, bundle.outputFiles, metadata, root, dist);
      const orphanStats = measure(orphan, bundle.outputFiles, metadata, root, dist);
      // Strip random temporary paths from evidence.
      initialStats.files = initialStats.files.map((file) =>
        unix(relative(join(consumer, 'out'), resolve(root, file))),
      );
      deferredStats.files = deferredStats.files.map((file) =>
        unix(relative(join(consumer, 'out'), resolve(root, file))),
      );
      orphanStats.files = orphanStats.files.map((file) =>
        unix(relative(join(consumer, 'out'), resolve(root, file))),
      );
      report.fixtures[name] = {
        initial: initialStats,
        deferred: deferredStats,
        orphan: orphanStats,
      };
    }
    const json = JSON.stringify(report, null, 2) + '\n';
    if (values.out) writeFileSync(resolve(values.out), json);
    else if (!values.check && !values.baseline) console.log(json);
    const failures = values.check ? checkConsumerReport(report) : [];
    if (values.baseline)
      failures.push(
        ...compareBaseline(report, JSON.parse(readFileSync(resolve(values.baseline), 'utf8'))),
      );
    if (failures.length) {
      console.error(failures.join('\n'));
      process.exitCode = 1;
    } else if (values.check)
      console.error('Verified ' + Object.keys(fixtures).length + ' consumer fixtures.');
  } finally {
    // Only delete the dedicated directory that this process just created.
    const realRoot = realpathSync(root);
    const realConsumer = realpathSync(consumer);
    if (
      dirname(realConsumer) !== realRoot ||
      !relative(realRoot, realConsumer).startsWith('.hyalo-bundle-probe-')
    )
      throw new Error('Refusing to delete an unexpected probe directory.');
    rmSync(realConsumer, { recursive: true, force: true });
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  await main();

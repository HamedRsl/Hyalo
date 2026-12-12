import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import ts from 'typescript';

const dist = resolve('dist/hyalo');
const snapshot = resolve('docs/packed-api.json');
const preview = new Set(['./chat', './notification-center', './keypad']);
const pkg = JSON.parse(readFileSync(join(dist, 'package.json'), 'utf8'));
const npm = process.env.npm_execpath;
if (!npm) throw new Error('Run npm run docs:packed-api or npm run check:packed-api.');

const [{ files }] = JSON.parse(
  execFileSync(process.execPath, [npm, 'pack', '--dry-run', '--json', '--ignore-scripts', dist], {
    encoding: 'utf8',
  }),
);
const paths = new Set(files.map(({ path }) => path));
const exports = Object.entries(pkg.exports).sort(([a], [b]) => (a < b ? -1 : a === b ? 0 : 1));
const declarations = exports.flatMap(([, targets]) =>
  targets.types ? [resolve(dist, targets.types)] : [],
);
const compiler = ts.createProgram(declarations, {
  module: ts.ModuleKind.Preserve,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  noEmit: true,
  skipLibCheck: true,
});
const checker = compiler.getTypeChecker();
const printer = ts.createPrinter({ newLine: ts.NewLineKind.LineFeed, removeComments: true });

function resolvePackedTarget(entry, target) {
  const path = target.replace(/^\.\//u, '');
  if (!path.includes('*')) {
    if (paths.has(path)) return;
  } else {
    // All stars in an exports target substitute the same public subpath.
    const fragments = path.split('*').map((part) => part.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'));
    const pattern = new RegExp(`^${fragments[0]}(.+)${fragments.slice(1).join('(?:\\1)')}$`, 'u');
    const matches = [...paths].filter((file) => pattern.test(file)).sort();
    if (matches.length) return matches;
  }
  throw new Error(`${entry} points to ${target}, which is missing from the package.`);
}

const api = {};
for (const [entry, targets] of exports) {
  const wildcardPaths = Object.fromEntries(
    Object.entries(targets).flatMap(([condition, target]) => {
      const matches = resolvePackedTarget(entry, target);
      return matches ? [[condition, matches]] : [];
    }),
  );
  const targetSnapshot = {
    targets,
    ...(Object.keys(wildcardPaths).length && { wildcardPaths }),
  };
  if (!targets.types) {
    api[entry] = {
      status: entry === './package.json' ? 'compatibility' : 'stable',
      ...targetSnapshot,
    };
    continue;
  }
  const source = compiler.getSourceFile(resolve(dist, targets.types));
  const symbol = source && checker.getSymbolAtLocation(source);
  if (!symbol) throw new Error(`Missing declaration module for ${entry}.`);
  const symbols = checker
    .getExportsOfModule(symbol)
    .map(({ name }) => name)
    .filter((name) => !name.startsWith('ɵ'))
    .sort();
  // Keep the emitted declaration graph, including Angular's selector and input metadata.
  const declarationHash = createHash('sha256').update(printer.printFile(source)).digest('hex');
  const status = entry === '.' ? 'compatibility' : preview.has(entry) ? 'preview' : 'stable';
  api[entry] = { status, ...targetSnapshot, symbols, declarationHash };
}
for (const entry of preview)
  if (!api[entry]?.symbols) throw new Error(`Preview entry ${entry} is missing from the package.`);

const serialized = JSON.stringify(api, null, 2) + '\n';
if (process.argv.includes('--write')) {
  writeFileSync(snapshot, serialized);
  console.log(`Recorded packed public API for ${exports.length} package exports.`);
} else {
  const previous = readFileSync(snapshot, 'utf8').replace(/\r\n/gu, '\n');
  if (previous !== serialized) {
    const baseline = JSON.parse(previous);
    for (const entry of new Set([...Object.keys(baseline), ...Object.keys(api)])) {
      if (JSON.stringify(baseline[entry]) !== JSON.stringify(api[entry])) {
        console.error(`Packed API changed: ${entry}`);
      }
    }
    throw new Error(
      'For intentional changes, run npm run docs:packed-api and update migration notes.',
    );
  }
  console.log(`Verified packed public API for ${exports.length} package exports.`);
}

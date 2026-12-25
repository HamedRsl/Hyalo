import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import ts from 'typescript';

const packageName = '@hyalo/angular';
const unix = (path) => path.split(sep).join('/');
const sorted = (values) => [...new Set(values)].sort();
const manifest = (path) => JSON.parse(readFileSync(path, 'utf8'));

export function dependencyPackage(specifier) {
  if (specifier.startsWith('.') || specifier.startsWith('#')) return null;
  const parts = specifier.split('/');
  return specifier.startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}

/** Parse literal module edges with exact kind and source location; do not conflate types with runtime. */
export function moduleEdges(text, file, scriptKind = ts.ScriptKind.TS) {
  const ast = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, scriptKind);
  const edges = [];
  const add = (node, specifier, kind) => {
    const line = ast.getLineAndCharacterOfPosition(node.getStart(ast)).line + 1;
    const literal =
      specifier &&
      (ts.isStringLiteralLike(specifier) || ts.isNoSubstitutionTemplateLiteral(specifier));
    edges.push({
      kind: literal ? kind : 'nonliteral-dynamic',
      specifier: literal ? specifier.text : null,
      line,
    });
  };
  const walk = (node) => {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const named = clause?.namedBindings;
      const typeOnly =
        clause?.isTypeOnly ||
        (clause &&
          !clause.name &&
          named &&
          ts.isNamedImports(named) &&
          named.elements.length > 0 &&
          named.elements.every((item) => item.isTypeOnly));
      add(node, node.moduleSpecifier, !clause ? 'bare' : typeOnly ? 'type' : 'static');
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      const clause = node.exportClause;
      const typeOnly =
        node.isTypeOnly ||
        (clause &&
          ts.isNamedExports(clause) &&
          clause.elements.length > 0 &&
          clause.elements.every((item) => item.isTypeOnly));
      add(node, node.moduleSpecifier, typeOnly ? 'type' : 'static');
    } else if (ts.isImportTypeNode(node)) {
      if (ts.isLiteralTypeNode(node.argument)) add(node, node.argument.literal, 'type');
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      add(node, node.arguments[0], 'dynamic');
    }
    ts.forEachChild(node, walk);
  };
  walk(ast);
  return edges;
}

function sourceFiles(root) {
  return readdirSync(root, { withFileTypes: true }).flatMap((item) => {
    const file = join(root, item.name);
    if (item.isDirectory()) return sourceFiles(file);
    return /(?<!\.spec|\.test|\.d)\.ts$/.test(item.name) ? [file] : [];
  });
}

/** Discover nested secondary entry points (including testing-only harnesses). */
function sourceFilesForEntries(root) {
  return readdirSync(root, { withFileTypes: true }).flatMap((item) => {
    if (!item.isDirectory()) return [];
    const directory = join(root, item.name);
    return [
      ...(existsSync(join(directory, 'ng-package.json')) ? [directory] : []),
      ...sourceFilesForEntries(directory),
    ];
  });
}

/** Follow any graph using the selected edge kinds, without double-counting shared modules. */
export function graphClosure(start, readEdges, kinds) {
  const queue = [start];
  const visited = new Set(queue);
  const external = new Set();
  for (const file of queue) {
    for (const edge of readEdges(file)) {
      if (!kinds.has(edge.kind)) continue;
      if (edge.target) {
        if (!visited.has(edge.target)) {
          visited.add(edge.target);
          queue.push(edge.target);
        }
      } else if (edge.specifier) external.add(edge.specifier);
    }
  }
  return { files: sorted(visited), external: sorted(external) };
}

const STATIC = new Set(['static', 'bare']);
const ALL_RUNTIME = new Set(['static', 'bare', 'dynamic']);

/** Analyze actual distributed APF modules, including relative emitted shared chunks. */
export function auditEntries({ dist, source, nodeModules }) {
  const pkg = manifest(join(dist, 'package.json'));
  const exports = Object.fromEntries(
    Object.entries(pkg.exports ?? {}).flatMap(([subpath, conditions]) => {
      const file = conditions?.default ?? conditions?.import;
      return typeof file === 'string' && /\.m?js$/.test(file)
        ? [[subpath, unix(relative(dist, resolve(dist, file)))]]
        : [];
    }),
  );
  const sourceEntryNames = [
    '.',
    ...sourceFilesForEntries(source).map((file) => './' + unix(relative(source, file))),
  ];
  const sourceByOwner = new Map(sourceEntryNames.map((name) => [name, []]));
  for (const file of sourceFiles(source)) {
    const localPath = unix(relative(source, file));
    const owner =
      sourceEntryNames
        .filter((name) => name !== '.' && localPath.startsWith(name.slice(2) + '/'))
        .sort((a, b) => b.length - a.length)[0] ?? '.';
    for (const edge of moduleEdges(readFileSync(file, 'utf8'), localPath)) {
      sourceByOwner.get(owner).push({ ...edge, file: localPath });
    }
  }
  const modules = new Map();
  const resolveTarget = (from, specifier) => {
    if (specifier === packageName || specifier.startsWith(packageName + '/')) {
      const key = '.' + specifier.slice(packageName.length);
      if (!Object.hasOwn(exports, key)) throw new Error('Unresolved package export: ' + specifier);
      return exports[key];
    }
    if (specifier.startsWith('.')) {
      const absolute = resolve(dist, dirname(from), specifier);
      const local = unix(relative(dist, absolute));
      if (local.startsWith('../') || local === '..')
        throw new Error('Package module escapes dist: ' + specifier);
      const candidate = [absolute, absolute + '.mjs', absolute + '.js'].find(existsSync);
      if (!candidate) throw new Error('Unresolved relative module: ' + from + ': ' + specifier);
      return unix(relative(dist, candidate));
    }
    return null;
  };
  const edgesFor = (file) => {
    if (!modules.has(file)) {
      const absolute = resolve(dist, file);
      if (!existsSync(absolute)) throw new Error('Missing built module: ' + file);
      const text = readFileSync(absolute, 'utf8');
      modules.set(
        file,
        moduleEdges(text, file, ts.ScriptKind.JS).map((edge) => ({
          ...edge,
          target: edge.specifier ? resolveTarget(file, edge.specifier) : null,
        })),
      );
    }
    return modules.get(file);
  };
  const entries = {};
  const rootByModule = new Map(Object.entries(exports).map(([name, file]) => [file, name]));
  const externalPackages = new Set([
    ...Object.keys(pkg.peerDependencies ?? {}),
    ...Object.keys(pkg.dependencies ?? {}),
  ]);
  for (const name of Object.keys(exports).sort()) {
    const file = exports[name];
    const initial = graphClosure(file, edgesFor, STATIC);
    const reachable = graphClosure(file, edgesFor, ALL_RUNTIME);
    const deferredFiles = reachable.files.filter((item) => !initial.files.includes(item));
    const deferredExternal = reachable.external.filter((item) => !initial.external.includes(item));
    for (const specifier of reachable.external) externalPackages.add(dependencyPackage(specifier));
    const sourceEdges = sourceByOwner.get(name) ?? [];
    entries[name] = {
      module: file,
      directBuiltEdges: edgesFor(file),
      initial: {
        modules: initial.files,
        entryPoints: sorted(initial.files.map((item) => rootByModule.get(item)).filter(Boolean)),
        externalImports: initial.external,
      },
      deferredOnly: {
        modules: deferredFiles,
        entryPoints: sorted(deferredFiles.map((item) => rootByModule.get(item)).filter(Boolean)),
        externalImports: deferredExternal,
      },
      runtimeImportSites: reachable.files.flatMap((item) =>
        edgesFor(item)
          .filter((edge) => !edge.target || edge.kind === 'dynamic')
          .map((edge) => ({
            module: item,
            ...edge,
          })),
      ),
      sourceImports: {
        static: sorted(
          sourceEdges
            .filter((edge) => STATIC.has(edge.kind))
            .map((edge) => edge.specifier)
            .filter(Boolean),
        ),
        dynamic: sorted(
          sourceEdges.filter((edge) => edge.kind === 'dynamic').map((edge) => edge.specifier),
        ),
        typeOnly: sorted(
          sourceEdges.filter((edge) => edge.kind === 'type').map((edge) => edge.specifier),
        ),
        nonliteralDynamicSites: sourceEdges.filter((edge) => edge.kind === 'nonliteral-dynamic'),
        directExternalSites: sourceEdges.filter(
          (edge) => edge.specifier && !edge.specifier.startsWith('.'),
        ),
      },
    };
  }
  const dependencies = {};
  for (const name of sorted([...externalPackages].filter(Boolean))) {
    const file = nodeModules ? join(nodeModules, name, 'package.json') : null;
    const installed = file && existsSync(file) ? manifest(file) : {};
    dependencies[name] = {
      peerRange: pkg.peerDependencies?.[name] ?? null,
      optionalPeer: pkg.peerDependenciesMeta?.[name]?.optional ?? false,
      dependencyRange: pkg.dependencies?.[name] ?? null,
      installedVersion: installed.version ?? null,
      installedSideEffects: installed.sideEffects ?? null,
    };
  }
  return {
    schema: 1,
    package: pkg.name,
    version: pkg.version,
    sideEffects: pkg.sideEffects ?? null,
    sourceEntryPoints: sorted(sourceEntryNames),
    nonJsExports: Object.keys(pkg.exports ?? {})
      .filter((key) => !Object.hasOwn(exports, key))
      .sort(),
    entryCount: Object.keys(entries).length,
    builtModuleCount: modules.size,
    undeclaredRuntimePackages: Object.keys(dependencies).filter(
      (name) => !dependencies[name].peerRange && !dependencies[name].dependencyRange,
    ),
    dependencies,
    entries,
  };
}

/** Package shape and optional engines are enforced separately from byte-level consumer budgets. */
export function verifyEntryMatrix(matrix) {
  const errors = [];
  const built = Object.keys(matrix.entries).sort();
  if (JSON.stringify(built) !== JSON.stringify(matrix.sourceEntryPoints))
    errors.push('Built JavaScript exports differ from declared source entry points.');
  if (
    !Array.isArray(matrix.sideEffects) ||
    matrix.sideEffects.some((item) => !item.endsWith('.css'))
  )
    errors.push('Expected an explicit CSS-only sideEffects list.');
  if (matrix.undeclaredRuntimePackages.length)
    errors.push('Undeclared runtime packages: ' + matrix.undeclaredRuntimePackages.join(', '));
  if (
    matrix.dependencies['@angular/router']?.peerRange !==
      matrix.dependencies['@angular/core']?.peerRange ||
    !matrix.dependencies['@angular/router']?.optionalPeer
  )
    errors.push('Angular Router must be an optional peer with the same Angular range.');
  for (const [entry, report] of Object.entries(matrix.entries)) {
    const optional = report.initial.externalImports.filter(
      (specifier) => matrix.dependencies[dependencyPackage(specifier)]?.optionalPeer,
    );
    // The opt-in Jalali adapter intentionally needs the calendar implementation eagerly.
    const routerEntries = new Set(['./breadcrumb', './navigation-menu', './sidebar', './tabs']);
    const invalid = optional.filter((specifier) => {
      const dependency = dependencyPackage(specifier);
      return (
        !(entry === './dates-jalali' && dependency === 'jalaali-js') &&
        !(routerEntries.has(entry) && dependency === '@angular/router')
      );
    });
    if (invalid.length)
      errors.push(entry + ': unexpected eager optional peers: ' + invalid.join(', '));
    if (entry !== '.' && report.initial.entryPoints.includes('.'))
      errors.push(entry + ': static dependency on broad primary compatibility facade.');
  }
  return errors;
}

function main() {
  const { values } = parseArgs({
    options: {
      dist: { type: 'string' },
      source: { type: 'string' },
      out: { type: 'string' },
      check: { type: 'boolean' },
    },
  });
  const matrix = auditEntries({
    dist: resolve(values.dist ?? 'dist/hyalo'),
    source: resolve(values.source ?? 'projects/hyalo'),
    nodeModules: resolve('node_modules'),
  });
  const json = JSON.stringify(matrix, null, 2) + '\n';
  if (values.out) writeFileSync(resolve(values.out), json);
  else if (!values.check) console.log(json);
  if (values.check) {
    const errors = verifyEntryMatrix(matrix);
    if (errors.length) {
      console.error(errors.join('\n'));
      process.exitCode = 1;
    } else
      console.error(
        'Verified ' + matrix.entryCount + ' entry points and optional-peer boundaries.',
      );
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();

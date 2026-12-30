import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';
const root = resolve('projects/hyalo');
const entries = new Set([
  '.',
  ...readdirSync(root).filter((name) => existsSync(join(root, name, 'ng-package.json'))),
]);
const edges = new Map([...entries].map((entry) => [entry, new Set()]));
const problems = [];
function* files(dir) {
  for (const item of readdirSync(dir, { withFileTypes: true })) {
    const file = join(dir, item.name);
    if (item.isDirectory()) yield* files(file);
    else if (item.name.endsWith('.ts') && !file.includes(`${sep}testing${sep}`)) yield file;
  }
}
// These factories need the resolved locale for both message selection and number formatting.
const formatterFactories = new Set([
  'command/command.ts',
  'kanban/kanban.ts',
  'rich-text/rich-text.ts',
  'scheduler/scheduler.ts',
]);
for (const file of files(root)) {
  const first = relative(root, file).split(sep)[0];
  const owner = entries.has(first) ? first : '.';
  const source = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const visit = (node) => {
    let specifier;
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node))
      specifier = node.moduleSpecifier;
    else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword)
      specifier = node.arguments[0];
    if (specifier && ts.isStringLiteral(specifier)) {
      const name = specifier.text;
      if (file.endsWith('.spec.ts')) {
        if (name === '@hyalo/angular') problems.push(file + ': test imports compatibility facade');
        return;
      }
      if (name === '@hyalo/angular/core' && ts.isImportDeclaration(node)) {
        const bindings = node.importClause?.namedBindings;
        if (
          bindings &&
          ts.isNamedImports(bindings) &&
          bindings.elements.some(
            (item) => (item.propertyName ?? item.name).text === 'pickLocaleMessages',
          ) &&
          !formatterFactories.has(relative(root, file).split(sep).join('/'))
        )
          problems.push(file + ': use ɵinjectLocaleMessages for component messages');
      }
      if (name === '@hyalo/angular' || name.startsWith('@hyalo/angular/')) {
        const target = name === '@hyalo/angular' ? '.' : name.slice('@hyalo/angular/'.length);
        if (!entries.has(target)) problems.push(`${file}: unknown entry point ${name}`);
        else if (target !== owner) edges.get(owner).add(target);
        if (owner !== '.' && target === '.')
          problems.push(`${file}: implementation imports compatibility facade`);
      } else if (name.startsWith('.')) {
        const target = relative(root, resolve(dirname(file), name)).split(sep)[0];
        if (entries.has(target) && target !== owner)
          problems.push(`${file}: relative import crosses into ${target}`);
      }
      if (
        owner === 'core' &&
        /^(gsap|chart\.js|highlight\.js|jalaali-js|@fullcalendar\/[^/]+|@tiptap\/[^/]+|luxon)(\/|$)/.test(
          name,
        )
      )
        problems.push(`${file}: optional engine imported by core`);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
}
for (const target of edges.get('core') ?? [])
  if (target !== 'core') problems.push(`core depends on ${target}`);
for (const target of edges.get('motion') ?? [])
  if (!['core', 'motion'].includes(target)) problems.push(`motion depends on ${target}`);
const seen = new Set(),
  stack = new Set();
function walk(node, path = []) {
  if (stack.has(node)) {
    problems.push(`cycle: ${[...path, node].join(' -> ')}`);
    return;
  }
  if (seen.has(node)) return;
  stack.add(node);
  for (const next of edges.get(node) ?? []) walk(next, [...path, node]);
  stack.delete(node);
  seen.add(node);
}
for (const entry of entries) walk(entry);
if (process.argv.includes('--built')) {
  const built = resolve('dist/hyalo');
  if (!existsSync(join(built, 'package.json')))
    problems.push('Build the library before checking generated exports');
  else {
    const pkg = JSON.parse(readFileSync(join(built, 'package.json'), 'utf8'));
    for (const entry of entries) {
      const key = entry === '.' ? '.' : './' + entry;
      if (!pkg.exports?.[key]) problems.push(`Missing generated export ${key}`);
    }
    const builtRealPath = realpathSync(built);
    function inside(rootPath, file) {
      const rel = relative(rootPath, file);
      return rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
    }
    function inspectFile(entry, file, visited) {
      if (!inside(built, file)) {
        problems.push(`${entry}: static import resolves outside the package: ${file}`);
        return;
      }
      if (!existsSync(file) || !statSync(file).isFile()) {
        problems.push(`Missing build artifact for ${entry}: ${file}`);
        return;
      }
      const canonical = realpathSync(file);
      if (!inside(builtRealPath, canonical)) {
        problems.push(`${entry}: static import resolves outside the package: ${file}`);
        return;
      }
      if (visited.has(canonical)) return;
      visited.add(canonical);
      // Styles and other resource files cannot contain a static JavaScript module graph.
      if (!/\.(?:mjs|cjs|js)$/u.test(file)) return;
      const source = readFileSync(file, 'utf8');
      // Optional engines must remain outside the static import closure of basic controls,
      // including generated shared chunks imported or re-exported by an entry point.
      const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
      for (const node of ast.statements) {
        if (
          (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
          node.moduleSpecifier &&
          ts.isStringLiteral(node.moduleSpecifier)
        ) {
          const name = node.moduleSpecifier.text;
          if (
            /^(gsap|chart\.js|highlight\.js|jalaali-js|@fullcalendar\/[^/]+|@tiptap\/[^/]+|luxon)(\/|$)/.test(
              name,
            )
          )
            problems.push(`${entry}: eagerly imports ${name} (${relative(built, file)})`);
          if (name.startsWith('@hyalo/angular/'))
            inspect(name.slice('@hyalo/angular/'.length), visited);
          else if (name === '@hyalo/angular')
            problems.push(
              `${entry}: eagerly imports compatibility facade (${relative(built, file)})`,
            );
          else if (name.startsWith('./') || name.startsWith('../'))
            inspectFile(entry, resolve(dirname(file), name), visited);
        }
      }
    }
    function inspect(entry, visited = new Set()) {
      const exported = pkg.exports?.[entry === '.' ? '.' : './' + entry];
      const file = exported?.default ?? exported?.import;
      if (typeof file !== 'string') {
        problems.push(`Missing build artifact for ${entry}`);
        return;
      }
      inspectFile(entry, resolve(built, file), visited);
    }
    for (const entry of [
      'core',
      'button',
      'select',
      'sparkline',
      'dates',
      'dates-gregorian',
      'date-time-picker',
      'blocks',
    ])
      inspect(entry);
    for (const dependency of [
      'gsap',
      'chart.js',
      'highlight.js',
      'jalaali-js',
      '@fullcalendar/core',
      '@fullcalendar/daygrid',
      '@fullcalendar/timegrid',
      '@fullcalendar/list',
      '@fullcalendar/interaction',
      '@fullcalendar/luxon3',
      'luxon',
      '@tiptap/core',
      '@tiptap/pm',
      '@tiptap/starter-kit',
      '@tiptap/extension-image',
      '@tiptap/extension-placeholder',
      '@tiptap/extension-character-count',
    ]) {
      const range = pkg.peerDependencies?.[dependency];
      if (typeof range !== 'string' || !range.trim())
        problems.push(`${dependency}: missing optional peer range`);
      if (!pkg.peerDependenciesMeta?.[dependency]?.optional)
        problems.push(`${dependency}: missing optional peer metadata`);
    }
  }
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else
  console.log(
    `Package boundaries verified: ${entries.size} entry points, acyclic dependencies${process.argv.includes('--built') ? ', generated exports and isolated engine imports' : ''}`,
  );

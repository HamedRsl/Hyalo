// Generate the docs site's llms.txt from the docs navigation and the package entry points.
// Run with --check to fail when the committed file is stale.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import ts from 'typescript';

const output = 'projects/docs/public/llms.txt';
const pkg = JSON.parse(readFileSync('projects/hyalo/package.json', 'utf8'));

// nav.ts has no imports, so its transpiled source can be loaded as a module.
const navSource = ts.transpileModule(readFileSync('projects/docs/src/app/nav.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { NAV, PREVIEW_PATHS } = await import(
  'data:text/javascript,' + encodeURIComponent(navSource)
);

// Find secondary entry points the way ng-packagr does: every ng-package.json below the library,
// at any depth, outside node_modules, .git and the build output. Each keeps its full subpath
// (select/testing). Sorted folders walked parent first put select/testing right after select.
const library = 'projects/hyalo';
// ng-packagr accepts comments, trailing commas and a BOM in ng-package.json, so parse it the same lenient way.
const readNgPackage = (dir) => {
  const file = `${dir}/ng-package.json`;
  const { config, error } = ts.parseConfigFileTextToJson(file, readFileSync(file, 'utf8'));
  if (error)
    throw new Error(
      `Cannot read ${file}: ${ts.flattenDiagnosticMessageText(error.messageText, ' ')}`,
    );
  return config;
};
const dest = resolve(library, readNgPackage(library).dest ?? 'dist');
const findEntries = (subpath) =>
  readdirSync(subpath ? `${library}/${subpath}` : library, { withFileTypes: true })
    .filter(
      (item) => item.isDirectory() && !item.name.startsWith('.') && item.name !== 'node_modules',
    )
    .map((item) => (subpath ? `${subpath}/${item.name}` : item.name))
    .filter((child) => resolve(library, child) !== dest)
    .sort()
    .flatMap((child) => [
      ...(existsSync(`${library}/${child}/ng-package.json`) ? [child] : []),
      ...findEntries(child),
    ]);
const entries = findEntries('');
// ng-packagr's default entry file applies when ng-package.json does not name one.
const entryFiles = new Map(
  entries.map((entry) => [
    entry,
    resolve(
      library,
      entry,
      readNgPackage(`${library}/${entry}`).lib?.entryFile ?? 'src/public_api.ts',
    ),
  ]),
);

// Value exports are what consumers import; types and internal ɵ names are left out.
const program = ts.createProgram([...entryFiles.values()], {
  noEmit: true,
  skipLibCheck: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.Preserve,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  paths: Object.fromEntries(
    entries.map((entry) => [`${pkg.name}/${entry}`, [entryFiles.get(entry)]]),
  ),
});
const checker = program.getTypeChecker();
// A class exported with `export type` has no runtime value, so follow the alias chain one link
// at a time: any type-only import or export on the way makes the name type-only.
const isRuntimeExport = (symbol) => {
  const seen = new Set();
  let current = symbol;
  while (current.flags & ts.SymbolFlags.Alias) {
    // A circular re-export (TS2303) would otherwise loop forever.
    if (seen.has(current)) throw new Error(`Circular re-export of ${symbol.name}`);
    seen.add(current);
    if (current.declarations?.some(ts.isTypeOnlyImportOrExportDeclaration)) return false;
    current = checker.getImmediateAliasedSymbol(current);
    if (!current) return false;
  }
  return (current.flags & ts.SymbolFlags.Value) !== 0;
};
// The checker does not expose which names come only through `export type *`, so such names
// would be listed as runtime imports. Refuse the form instead of publishing a wrong list.
for (const file of program.getSourceFiles()) {
  // TypeScript keeps forward slashes on every OS, so compare by relative path, not by prefix.
  const inLibrary = relative(resolve(library), resolve(file.fileName));
  if (!inLibrary || inLibrary.startsWith('..') || isAbsolute(inLibrary)) continue;
  const star = file.statements.find(
    (node) => ts.isExportDeclaration(node) && node.isTypeOnly && !node.exportClause,
  );
  if (star)
    throw new Error(
      `${relative(process.cwd(), file.fileName)}: \`export type *\` is not supported; name the types instead`,
    );
}
const valueExports = (entry) => {
  const source = program.getSourceFile(entryFiles.get(entry));
  if (!source)
    throw new Error(`Missing entry file for ${pkg.name}/${entry}: ${entryFiles.get(entry)}`);
  const exported = checker.getExportsOfModule(checker.getSymbolAtLocation(source));
  // An entry point whose exports are all internal serves other entry points, not apps.
  if (exported.length && exported.every((symbol) => symbol.name.startsWith('ɵ'))) return undefined;
  const symbols = exported.filter(
    (symbol) => isRuntimeExport(symbol) && !symbol.name.startsWith('ɵ'),
  );
  const deprecated = symbols.every((symbol) => {
    const target = symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
    return target.getJsDocTags(checker).some((tag) => tag.name === 'deprecated');
  });
  const names = symbols.map((symbol) => symbol.name).sort();
  if (!names.length) throw new Error(`No value exports found for ${pkg.name}/${entry}`);
  return (deprecated ? ' (deprecated)' : '') + ': ' + names.join(', ');
};

// Links are relative to llms.txt, so they follow whatever base path serves the docs.
const link = (item) => `- [${item.label}](${item.path === '/' ? './' : item.path.slice(1)})`;
const previews = new Set(PREVIEW_PATHS.map((path) => path.split('/').pop()));
for (const preview of previews)
  if (!entries.includes(preview))
    throw new Error(`Preview page without an entry point: ${preview}`);

const documented = entries
  .map((entry) => [entry, valueExports(entry)])
  .filter(([, names]) => names !== undefined);

const content = [
  '# Hyalo',
  '',
  `> ${pkg.description}`,
  '',
  `Docs for ${pkg.name}, generated from the source, so the newest exports may need the next ` +
    'release. Until 1.0, a minor version can include breaking changes. Each component is a ' +
    'separate entry point. Entry points marked preview are app-specific compositions, so their ' +
    'API may still change.',
  '',
  '## Install',
  '',
  `- [${pkg.name} on npm](https://www.npmjs.com/package/${pkg.name}): ` +
    `run \`ng add ${pkg.name}\`, or install it and add ` +
    `\`node_modules/${pkg.name}/styles/hyalo.css\` before the app stylesheet.`,
  ...NAV.flatMap((group) => ['', `## ${group.title}`, '', ...group.items.map(link)]),
  '',
  '## Entry points',
  '',
  ...documented.map(
    ([entry, names]) =>
      `- \`${pkg.name}/${entry}\`${previews.has(entry) ? ' (preview)' : ''}` + names,
  ),
  '',
].join('\n');

if (process.argv.includes('--check')) {
  if (!existsSync(output) || readFileSync(output, 'utf8') !== content)
    throw new Error(`Stale ${output}: run npm run docs:llms`);
} else writeFileSync(output, content);
console.log(
  `llms.txt: ${NAV.flatMap((group) => group.items).length} pages, ${documented.length} entry points`,
);

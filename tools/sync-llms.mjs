// Generate the docs site's llms.txt from the docs navigation and the package entry points.
// Run with --check to fail when the committed file is stale.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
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

const entries = readdirSync('projects/hyalo', { withFileTypes: true })
  .filter((dir) => dir.isDirectory() && existsSync(`projects/hyalo/${dir.name}/ng-package.json`))
  .map((dir) => dir.name)
  .sort();

// Value exports are what consumers import; types and internal ɵ names are left out.
const program = ts.createProgram(
  entries.map((entry) => `projects/hyalo/${entry}/public-api.ts`),
  {
    noEmit: true,
    skipLibCheck: true,
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.Preserve,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    paths: { [`${pkg.name}/*`]: [resolve('projects/hyalo/*/public-api.ts')] },
  },
);
const checker = program.getTypeChecker();
const valueExports = (entry) => {
  const source = program.getSourceFile(`projects/hyalo/${entry}/public-api.ts`);
  const names = checker
    .getExportsOfModule(checker.getSymbolAtLocation(source))
    .filter((symbol) => {
      const target =
        symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol;
      return target.flags & ts.SymbolFlags.Value && !symbol.name.startsWith('ɵ');
    })
    .map((symbol) => symbol.name)
    .sort();
  if (!names.length) throw new Error(`No value exports found for ${pkg.name}/${entry}`);
  return names;
};

// Links are relative to llms.txt, so they follow whatever base path serves the docs.
const link = (item) => `- [${item.label}](${item.path === '/' ? './' : item.path.slice(1)})`;
const previews = new Set(PREVIEW_PATHS.map((path) => path.split('/').pop()));
for (const preview of previews)
  if (!entries.includes(preview))
    throw new Error(`Preview page without an entry point: ${preview}`);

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
  ...entries.map(
    (entry) =>
      `- \`${pkg.name}/${entry}\`${previews.has(entry) ? ' (preview)' : ''}: ` +
      valueExports(entry).join(', '),
  ),
  '',
].join('\n');

if (process.argv.includes('--check')) {
  if (!existsSync(output) || readFileSync(output, 'utf8') !== content)
    throw new Error(`Stale ${output}: run npm run docs:llms`);
} else writeFileSync(output, content);
console.log(
  `llms.txt: ${NAV.flatMap((group) => group.items).length} pages, ${entries.length} entry points`,
);

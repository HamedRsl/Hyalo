// Writes the sources for an older Angular major to compat/<target>/build/hyalo.
// projects/hyalo stays the only source tree and is never changed.
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, relative, resolve } from 'node:path';
import ts from 'typescript';

const target = process.argv[2] ?? 'angular21';
const manifest = JSON.parse(readFileSync('compat/manifest.json', 'utf8'))[target];
if (!manifest) throw new Error(`${target} is not in compat/manifest.json`);

const source = resolve('projects/hyalo');
const out = resolve('compat', target, 'build/hyalo');
const adapterEntry = (name) => `internal-${name}`;
rmSync(out, { recursive: true, force: true });

for (const name of ['src', 'styles', 'schematics', 'CHANGELOG.md', 'ng-package.json'])
  cpSync(join(source, name), join(out, name), { recursive: true });
for (const entry of manifest.entries)
  cpSync(join(source, entry), join(out, entry), { recursive: true });

for (const name of ['LICENSE', 'README.md']) cpSync(join(source, name), join(out, name));
cpSync(resolve('compat', target, 'THIRD_PARTY_NOTICES.md'), join(out, 'THIRD_PARTY_NOTICES.md'));

const ngPackage = JSON.parse(readFileSync(join(out, 'ng-package.json'), 'utf8'));
delete ngPackage.$schema;
ngPackage.dest = '../../dist';
ngPackage.assets.push('THIRD_PARTY_NOTICES.md');
writeFileSync(join(out, 'ng-package.json'), JSON.stringify(ngPackage, null, 2));

const packageJson = JSON.parse(readFileSync(join(source, 'package.json'), 'utf8'));
Object.assign(packageJson.peerDependencies, manifest.peerDependencies);
writeFileSync(join(out, 'package.json'), JSON.stringify(packageJson, null, 2));

for (const name of new Set(Object.values(manifest.adapters))) {
  const dir = join(out, adapterEntry(name));
  mkdirSync(dir);
  cpSync(resolve('compat', target, `${name}.ts`), join(dir, 'public-api.ts'));
  cpSync(resolve('compat', target, `${name}.spec.ts`), join(dir, `${name}.spec.ts`));
  writeFileSync(join(dir, 'ng-package.json'), '{ "lib": { "entryFile": "public-api.ts" } }');
}

const used = new Set();
let touchControls = 0;
const skipped = [];
for (const item of readdirSync(out, { recursive: true, withFileTypes: true })) {
  if (!item.isFile()) continue;
  const file = join(item.parentPath, item.name);
  if (item.name.endsWith('.html')) {
    const html = readFileSync(file, 'utf8');
    const next = Object.entries(manifest.templateRefs).reduce(
      (value, [from, to]) => value.replaceAll(`="${from}"`, `="${to}"`),
      html,
    );
    if (next !== html) writeFileSync(file, next);
    continue;
  }
  if (!item.name.endsWith('.ts')) continue;
  const name = relative(out, file);
  if (name.startsWith('internal-') || name.startsWith('schematics')) continue;
  const text = readFileSync(file, 'utf8');
  const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const edits = [];
  let missing = false;

  for (const statement of tree.statements) {
    const from = statement.moduleSpecifier;
    if (!from) continue;
    const adapter = manifest.adapters[from.text];
    if (adapter) {
      used.add(from.text);
      edits.push([from.getStart(), from.end, `'@hyalo/angular/${adapterEntry(adapter)}'`]);
    }
    const entry = /^@hyalo\/angular\/([^/]+)/u.exec(from.text)?.[1];
    if (entry && !manifest.entries.includes(entry)) missing = true;
  }
  if (missing) {
    if (!name.endsWith('.spec.ts')) throw new Error(`${name} needs an entry that is not listed`);
    skipped.push(name);
    rmSync(file);
    continue;
  }

  // Signal Forms 21 marks a field as touched from `touchedChange`, 22 from `touch`.
  if (manifest.touchedChange && !name.endsWith('.spec.ts')) {
    const visit = (node) => {
      if (
        ts.isPropertyDeclaration(node) &&
        node.name.getText() === 'touch' &&
        node.initializer?.getText() === 'output<void>()'
      ) {
        touchControls++;
        edits.push([
          node.end,
          node.end,
          `
  /** Tells Angular 21 Signal Forms that the control was touched. */
  readonly touchedChange = output<boolean>();
  private readonly touchBridge = this.touch.subscribe(() => this.touchedChange.emit(true));`,
        ]);
      }
      ts.forEachChild(node, visit);
    };
    visit(tree);
  }

  if (!edits.length) continue;
  let result = text;
  for (const [start, end, value] of edits.sort((a, b) => b[0] - a[0]))
    result = result.slice(0, start) + value + result.slice(end);
  writeFileSync(file, result);
}

for (const name of Object.keys(manifest.adapters))
  if (!used.has(name)) throw new Error(`No source file imports ${name}`);
if (manifest.touchedChange && !touchControls) throw new Error('No touch output was found');
if (!existsSync(join(out, 'src/public-api.ts'))) throw new Error('The primary entry is missing');
console.log(`${target}: ${manifest.entries.length} entries, ${touchControls} touch controls.`);
if (skipped.length) console.log(`Specs that need other entries:\n  ${skipped.join('\n  ')}`);

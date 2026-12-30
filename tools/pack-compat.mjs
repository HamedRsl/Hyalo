// Turns compat/<target>/dist into a publishable package under its own name.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const target = process.argv[2] ?? 'angular21';
const { packageName } = JSON.parse(readFileSync('compat/manifest.json', 'utf8'))[target];
const dist = resolve('compat', target, 'dist');

// The package imports its own entries. Under an npm alias only its real name resolves in
// every package manager, because Node resolves a package's own name from its package.json.
for (const item of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!item.isFile() || !/\.(?:mjs|d\.ts)$/u.test(item.name)) continue;
  const file = join(item.parentPath, item.name);
  const text = readFileSync(file, 'utf8');
  const next = text.replace(/(['"])@hyalo\/angular(?=[/'"])/gu, `$1${packageName}`);
  if (next !== text) writeFileSync(file, next);
}
const packageFile = join(dist, 'package.json');
const packageJson = JSON.parse(readFileSync(packageFile, 'utf8'));
packageJson.name = packageName;
writeFileSync(packageFile, JSON.stringify(packageJson, null, 2));
console.log(`Prepared ${packageName}@${packageJson.version}`);

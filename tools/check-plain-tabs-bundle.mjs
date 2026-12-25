import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

export function inspectPlainTabsBundle(stats) {
  const outputs = new Map(
    Object.entries(stats.outputs ?? {}).map(([name, value]) => [name.replaceAll('\\', '/'), value]),
  );
  const entry = [...outputs].find(([, output]) =>
    output.entryPoint?.replaceAll('\\', '/').endsWith('plain-tabs-main.ts'),
  );
  if (!entry) throw new Error('Plain tabs entry not found in production metadata');
  const initial = new Set();
  function visit(key) {
    if (initial.has(key)) return;
    const output = outputs.get(key);
    if (!output) throw new Error('Unknown emitted output: ' + key);
    initial.add(key);
    for (const edge of output.imports ?? []) {
      if (!edge.external && edge.kind === 'import-statement') {
        const path = edge.path.replaceAll('\\', '/');
        const target = outputs.has(path)
          ? path
          : [...outputs.keys()].find(
              (name) =>
                name.endsWith('/' + path.replace(/^\.\//, '')) ||
                name === path.replace(/^\.\//, ''),
            );
        if (!target) throw new Error('Missing emitted import: ' + path);
        visit(target);
      }
    }
  }
  visit(entry[0]);
  const count = (keys, pattern) =>
    [...keys].reduce(
      (sum, key) =>
        sum +
        Object.entries(outputs.get(key).inputs ?? {}).reduce(
          (subtotal, [name, value]) =>
            subtotal + (pattern.test(name.replaceAll('\\', '/')) ? value.bytesInOutput : 0),
          0,
        ),
      0,
    );
  return {
    initialRouter: count(initial, /(?:^|\/)@angular\/router\//),
    totalRouter: count(outputs.keys(), /(?:^|\/)@angular\/router\//),
    initialTabs: count(initial, /hyalo-angular-tabs\.mjs$/),
  };
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const result = inspectPlainTabsBundle(JSON.parse(readFileSync(process.argv[2], 'utf8')));
  console.log(result);
  if (!result.initialTabs || result.initialRouter || result.totalRouter) process.exitCode = 1;
}

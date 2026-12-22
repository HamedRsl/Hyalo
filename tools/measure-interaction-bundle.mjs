// Run after npm run build:lib. Reuse this command on both revisions of the packed sources.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const dist = resolve('dist/hyalo');
const manifest = JSON.parse(await readFile(resolve(dist, 'package.json'), 'utf8'));
const packageResolver = {
  name: 'hyalo-built-entry-points',
  setup(builder) {
    builder.onResolve({ filter: /^@hyalo\/angular(?:\/|$)/ }, ({ path }) => {
      const subpath = '.' + path.slice('@hyalo/angular'.length);
      const entry = manifest.exports[subpath];
      if (!entry?.default) throw new Error('Missing built export: ' + path);
      return { path: resolve(dist, entry.default) };
    });
  },
};
const fixtures = {
  'local icon': "import { HyIcon } from '@hyalo/angular/icon'; globalThis.hyaloProbe = HyIcon;",
  'interactive button':
    "import { HyButton } from '@hyalo/angular/button'; globalThis.hyaloProbe = HyButton;",
};
const results = {};
for (const [label, contents] of Object.entries(fixtures)) {
  const bundle = await build({
    stdin: { contents, resolveDir: process.cwd() },
    bundle: true,
    splitting: true,
    minify: true,
    format: 'esm',
    platform: 'browser',
    target: 'chrome120',
    outdir: 'dist/performance-probe',
    define: { ngDevMode: 'false' },
    write: false,
    plugins: [packageResolver],
  });
  const files = bundle.outputFiles;
  // esbuild may put code shared by the entry and an optional module in a common chunk.
  // Follow only static imports from the entry; do not charge optional chunks until requested.
  const queue = files.filter(({ path }) => path.endsWith('stdin.js'));
  const seen = new Set(queue);
  for (const { path, text } of queue) {
    for (const match of text.matchAll(/(?:from|import)\s*["'](\.\/[^"']+\.js)["']/g)) {
      const target = files.find((file) => file.path === resolve(path, '..', match[1]));
      if (target && !seen.has(target)) {
        seen.add(target);
        queue.push(target);
      }
    }
  }
  if (!queue.length) throw new Error('Missing fixture entry: ' + label);
  const bytes = (output) => ({
    raw: output.reduce((n, file) => n + file.contents.length, 0),
    gzip: output.reduce((n, file) => n + gzipSync(file.contents).length, 0),
  });
  results[label] = { initial: bytes(queue), lazy: bytes(files.filter((file) => !seen.has(file))) };
}
console.log(JSON.stringify(results, null, 2));

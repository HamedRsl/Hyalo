// Reproducible, analysis-only CSS attribution. No CSS features are removed from the library.
import { createRequire } from 'node:module';
import { gzipSync, brotliCompressSync } from 'node:zlib';
import { dirname, basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const source = fileURLToPath(new URL('../projects/hyalo/styles/', import.meta.url));
const require = createRequire(new URL('../package.json', import.meta.url));
const esbuild = require('esbuild');
const layer = '@layer hy.reset,hy.tokens,hy.base,hy.utilities;\n';
const overlays = ['select', 'dialog', 'popover', 'toast', 'rich-text'];
const parts = {
  reset: 'hy.reset',
  tokens: 'hy.tokens',
  themes: 'hy.tokens',
  glass: 'hy.base',
  motion: 'hy.base',
  card: 'hy.base',
  navbar: 'hy.base',
  field: 'hy.base',
  typography: 'hy.utilities',
};
const imports = (selected) =>
  Object.entries(selected)
    .map(([name, group]) => `@import './parts/${name}.css' layer(${group});`)
    .join('\n');
const overlayImports = (names) =>
  names.map((name) => `@import './overlays/${name}.css';`).join('\n');

async function compile(name, css, resolveDir = source) {
  const result = await esbuild.build({
    stdin: { contents: css, resolveDir, sourcefile: 'fixture.css', loader: 'css' },
    bundle: true,
    minify: true,
    write: false,
    outdir: resolve(source, '..', '__virtual-css-analysis__'),
    loader: { '.woff2': 'file', '.woff': 'file', '.ttf': 'file' },
    target: ['chrome131', 'firefox132', 'safari18'],
  });
  const file = result.outputFiles.find((entry) => entry.path.endsWith('.css'));
  if (!file) throw new Error('CSS output missing');
  const bytes = file.contents;
  return {
    name,
    raw: bytes.length,
    gzip: gzipSync(bytes, { level: 9 }).length,
    brotli: brotliCompressSync(bytes).length,
    assets: result.outputFiles
      .filter((entry) => !entry.path.endsWith('.css'))
      .map((entry) => ({ name: basename(entry.path), bytes: entry.contents.length })),
  };
}
const rows = [];
rows.push(await compile('full', "@import './hyalo.css';"));
rows.push(await compile('core', "@import './hyalo-core.css';"));
rows.push(
  await compile('small-modular', "@import './hyalo-core.css';\n" + overlayImports(['dialog'])),
);
rows.push(
  await compile(
    'expanded-modular',
    "@import './hyalo-core.css';\n" + overlayImports(['dialog', 'select']),
  ),
);
rows.push(
  await compile(
    'dialog-only-excluding-drawer-attribution',
    layer + imports(parts) + "\n@import './parts/dialog.css' layer(hy.base);",
  ),
);
for (const [part, group] of Object.entries(parts)) {
  rows.push(
    await compile('part-' + part, layer + `@import './parts/${part}.css' layer(${group});`),
  );
  const without = Object.fromEntries(Object.entries(parts).filter(([key]) => key !== part));
  rows.push(
    await compile('full-minus-' + part, layer + imports(without) + '\n' + overlayImports(overlays)),
  );
}
for (const name of overlays) {
  rows.push(await compile('overlay-' + name, overlayImports([name])));
  rows.push(
    await compile(
      'full-minus-overlay-' + name,
      layer + imports(parts) + '\n' + overlayImports(overlays.filter((x) => x !== name)),
    ),
  );
}
if (process.argv[2]) {
  const material = resolve(process.argv[2]);
  rows.push(
    await compile('material-theme', `@import './${basename(material)}';`, dirname(material)),
  );
}
console.log(
  JSON.stringify(
    {
      commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
      node: process.version,
      esbuild: esbuild.version,
      rows,
    },
    null,
    2,
  ),
);

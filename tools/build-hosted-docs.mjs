import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const workspace = fileURLToPath(new URL('../', import.meta.url));

/** Keep the hosting prefix explicit, local and independent of Angular build profiles. */
export function hostedBase(args = [], configured = '/docs/') {
  let value = configured;
  if (args.length === 2 && args[0] === '--base-href') value = args[1];
  else if (args.length === 1 && args[0].startsWith('--base-href='))
    value = args[0].slice('--base-href='.length);
  else if (args.length) throw new Error('Usage: build:docs:site [--base-href /path/]');

  if (typeof value !== 'string' || !/^\/(?:[\w.~%-]+\/?)*$/.test(value) || value.includes('//'))
    throw new Error('The docs base must be an absolute site-local directory.');

  const segments = value.split('/').filter(Boolean);
  if (segments.some((segment) => ['.', '..'].includes(segment) || segment.includes('%')))
    throw new Error('The docs base must not contain traversal or encoded segments.');
  return segments.length ? '/' + segments.join('/') + '/' : '/';
}

/** Angular receives a CLI argument rather than a second persistent build configuration. */
export function angularDocsArgs(base) {
  return ['build', 'docs', '--configuration=production', '--base-href', base];
}

function run(script, args = []) {
  const result = spawnSync(process.execPath, [resolve(workspace, script), ...args], {
    cwd: workspace,
    stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('Docs command failed: ' + script);
}

export function buildHostedDocs(base) {
  run('tools/sync-example-sources.mjs');
  run('node_modules/@angular/cli/bin/ng.js', angularDocsArgs(base));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    buildHostedDocs(hostedBase(process.argv.slice(2), process.env.HYALO_DOCS_BASE));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}

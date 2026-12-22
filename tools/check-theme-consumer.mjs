// Exercise the real Angular CLI with a freshly packed Hyalo artifact in an isolated workspace.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../node_modules/@angular/cli/bin/ng.js', import.meta.url));
const npm = process.env.npm_execpath;
assert(
  npm && existsSync(npm),
  'Run with npm exec -- node tools/check-theme-consumer.mjs [archive]',
);
assert(existsSync(cli), 'Install the repository Angular CLI first.');
const packageDir = fileURLToPath(new URL('../dist/hyalo', import.meta.url));
const root = resolve(tmpdir());
const dir = mkdtempSync(join(root, 'hyalo-theme-consumer-'));
const run = (binary, args, expected = 0, cwd = dir) => {
  const result = spawnSync(process.execPath, [binary, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, NG_CLI_ANALYTICS: 'false' },
    timeout: 180_000,
  });
  assert.ifError(result.error);
  assert.equal(result.status, expected, [result.stdout, result.stderr].join('\n'));
  return { stdout: result.stdout, stderr: result.stderr };
};
try {
  const archive = process.argv[2]
    ? resolve(process.argv[2])
    : (() => {
        const output = run(npm, ['pack', '--json', '--pack-destination', dir], 0, packageDir);
        const result = JSON.parse(output.stdout);
        return join(dir, result[0].filename);
      })();
  assert(existsSync(archive), 'Expected a packed Hyalo archive.');

  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({ name: 'hyalo-theme-smoke', version: '1.0.0', private: true }),
  );
  // Only install the target package; the already-installed workspace CLI supplies devkit and the
  // schematic runtime. No peer auto-install or global CLI/framework changes are needed.
  run(npm, [
    'install',
    '--legacy-peer-deps',
    '--ignore-scripts',
    '--no-package-lock',
    '--no-audit',
    '--no-fund',
    archive,
  ]);
  const workspace = {
    version: 1,
    projects: {
      app: {
        root: '',
        projectType: 'application',
        sourceRoot: 'src',
        architect: {
          build: {
            builder: '@angular/build:application',
            options: { styles: ['src/styles.css'] },
            configurations: { production: { styles: ['src/prod.css'] } },
          },
        },
      },
    },
  };
  mkdirSync(join(dir, 'src'), { recursive: true });
  for (const style of ['styles.css', 'prod.css']) writeFileSync(join(dir, 'src', style), '');
  const workspacePath = join(dir, 'angular.json');
  writeFileSync(workspacePath, JSON.stringify(workspace, null, 2));
  writeFileSync(
    join(dir, 'brand.json'),
    JSON.stringify({
      version: 1,
      name: 'packed-theme',
      light: { primary: '#123456' },
      dark: { primary: '#abcdee' },
      material: 'solid',
      density: 'compact',
    }),
  );
  const css = join(dir, 'src/themes/packed-theme.css');
  const json = join(dir, 'src/themes/packed-theme.json');
  const generate = [
    'generate',
    '@hyalo/angular:theme',
    '--config=brand.json',
    '--output-path=src/themes',
    '--wire',
    '--project=app',
    '--interactive=false',
  ];
  const original = readFileSync(workspacePath, 'utf8');
  run(cli, [...generate, '--dry-run']);
  assert(!existsSync(css));
  assert(!existsSync(json));
  assert.equal(readFileSync(workspacePath, 'utf8'), original);
  run(cli, generate);
  const cssContent = readFileSync(css, 'utf8');
  const jsonContent = readFileSync(json, 'utf8');
  assert.match(cssContent, /light-dark\(#123456, #abcdee\)/);
  assert.match(cssContent, /data-hy-custom-theme='packed-theme'/);
  assert.equal(JSON.parse(jsonContent).name, 'packed-theme');
  const after = readFileSync(workspacePath, 'utf8');
  const build = JSON.parse(after).projects.app.architect.build;
  assert.deepEqual(build.options.styles, ['src/styles.css', 'src/themes/packed-theme.css']);
  assert.deepEqual(build.configurations.production.styles, [
    'src/prod.css',
    'src/themes/packed-theme.css',
  ]);
  run(cli, generate);
  assert.equal(readFileSync(css, 'utf8'), cssContent);
  assert.equal(readFileSync(json, 'utf8'), jsonContent);
  assert.equal(readFileSync(workspacePath, 'utf8'), after);
  writeFileSync(css, cssContent + '\n/* locally edited */\n');
  const refused = run(cli, generate, 1);
  assert.match(refused.stdout + refused.stderr, /refusing to overwrite/i);
  assert.equal(readFileSync(css, 'utf8'), cssContent + '\n/* locally edited */\n');
  console.log(
    'Packed theme consumer: CLI dry-run, generation, wiring, identical rerun and overwrite refusal passed.',
  );
} finally {
  // Delete only the explicitly created, resolved scratch workspace.
  const path = resolve(dir);
  const child = relative(root, path);
  assert(!child.includes(sep) && child.startsWith('hyalo-theme-consumer-'));
  rmSync(path, { recursive: true, force: true });
}

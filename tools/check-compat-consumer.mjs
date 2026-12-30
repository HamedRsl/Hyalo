// Installs packed Hyalo packages from a local registry in fresh apps and builds them.
// node tools/check-compat-consumer.mjs <folder with .tgz files> <output folder>
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const tarballs = resolve(process.argv[2]);
const out = resolve(process.argv[3]);
const pnpm = process.env.PNPM_CLI;
const compat = '@hyalo/angular-compat21';

const CASES = {
  'ng21-npm': {
    angular: '21.2.28',
    cdk: '21.2.14',
    build: '21.2.34',
    ts: '~5.9.0',
    hyalo: `npm:${compat}@0.9.0`,
  },
  'ng21-pnpm': {
    angular: '21.2.28',
    cdk: '21.2.14',
    build: '21.2.34',
    ts: '~5.9.0',
    hyalo: `npm:${compat}@0.9.0`,
    pnpm: true,
  },
  'ng21-min': {
    angular: '21.2.0',
    cdk: '21.2.0',
    build: '21.2.0',
    ts: '~5.9.0',
    hyalo: `npm:${compat}@0.9.0`,
  },
  'ng21-native-package': {
    angular: '21.2.28',
    cdk: '21.2.14',
    build: '21.2.34',
    ts: '~5.9.0',
    hyalo: '0.9.0',
  },
  'ng22-npm': { angular: '22.2.3', cdk: '22.2.5', build: '22.2.5', ts: '~6.0.2', hyalo: '0.9.0' },
  'ng22-pnpm': {
    angular: '22.2.3',
    cdk: '22.2.5',
    build: '22.2.5',
    ts: '~6.0.2',
    hyalo: '0.9.0',
    pnpm: true,
  },
};

// Cases that must fail, with the step that has to stop them.
const EXPECTED = { 'ng21-native-package': 'install' };
const npmCli = process.env.npm_execpath;
if (!npmCli) throw new Error('Set npm_execpath to the npm-cli.js file, or run this through npm.');

// Only the @hyalo scope comes from here. Everything else uses the normal registry.
const packages = new Map();
for (const file of readdirSync(tarballs).filter(
  (name) => name.startsWith('hyalo-') && name.endsWith('.tgz'),
)) {
  const data = readFileSync(join(tarballs, file));
  const manifest = JSON.parse(
    execFileSync('tar', ['-xzOf', join(tarballs, file), 'package/package.json'], {
      encoding: 'utf8',
    }),
  );
  const versions = packages.get(manifest.name) ?? {};
  versions[manifest.version] = { file, data, manifest };
  packages.set(manifest.name, versions);
}
const server = createServer((request, response) => {
  const url = decodeURIComponent(request.url);
  for (const [name, versions] of packages) {
    const file = Object.values(versions).find((item) => url === `/${item.file}`);
    if (file) return response.end(file.data);
    if (url !== `/${name}`) continue;
    const base = `http://localhost:${server.address().port}`;
    const entries = Object.entries(versions).map(([version, item]) => [
      version,
      {
        ...item.manifest,
        dist: {
          tarball: `${base}/${item.file}`,
          integrity: `sha512-${createHash('sha512').update(item.data).digest('base64')}`,
        },
      },
    ]);
    response.setHeader('content-type', 'application/json');
    return response.end(
      JSON.stringify({
        name,
        'dist-tags': { latest: '0.9.0' },
        versions: Object.fromEntries(entries),
      }),
    );
  }
  response.statusCode = 404;
  response.end('{}');
});
await new Promise((done) => server.listen(0, done));

const run = (cwd, args) =>
  new Promise((done) => {
    const child = spawn(process.execPath, args, {
      cwd,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, CI: '1', NG_CLI_ANALYTICS: 'false' },
    });
    let log = '';
    child.stdout.on('data', (data) => (log += data));
    child.stderr.on('data', (data) => (log += data));
    child.on('close', (code) => done({ code, log }));
  });

const APP = `
import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { FormField, form, required } from '@angular/forms/signals';
import { provideHyalo } from '@hyalo/angular/core';
import { HyForms, HY_TEXT_FIELD } from '@hyalo/angular/field';
import { HySelect } from '@hyalo/angular/select';

@Component({
  selector: 'app-root',
  imports: [FormField, HY_TEXT_FIELD, HyForms, HySelect, ReactiveFormsModule],
  template: \`
    <hy-field label="Size" id="signal"><hy-select [options]="options" [formField]="fields.size" [optionTemplate]="option" /></hy-field>
    <hy-field label="Color" id="classic"><hy-select hyForms [options]="options" [formControl]="color" /></hy-field>
    <ng-template #option let-item><svg width="12" height="12"><circle cx="6" cy="6" r="5" /></svg> {{ item.label }}</ng-template>
    <button id="after" type="button">After</button>
    <output id="state">{{ fields.size().value() }}|{{ fields.size().touched() }}|{{ fields.size().invalid() }}</output>
  \`,
})
class App {
  readonly options = Array.from({ length: 30 }, (_, index) => ({
    value: index,
    label: ['Small', 'Medium', 'Large'][index] ?? 'Option ' + index,
    disabled: index === 3,
  }));
  readonly model = signal({ size: null as number | null });
  readonly fields = form(this.model, (path) => required(path.size));
  readonly color = new FormControl<number | null>(null, Validators.required);
}
bootstrapApplication(App, { providers: [provideZonelessChangeDetection(), provideHyalo()] });
`;

function writeApp(dir, item) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, 'src'), { recursive: true });
  const write = (name, value) =>
    writeFileSync(
      join(dir, name),
      typeof value === 'string' ? value : JSON.stringify(value, null, 2),
    );
  const registry = `http://localhost:${server.address().port}`;
  write('.npmrc', `@hyalo:registry=${registry}/\n`);
  write('package.json', {
    name: 'consumer',
    private: true,
    dependencies: {
      '@angular/aria': item.cdk,
      '@angular/cdk': item.cdk,
      '@angular/common': item.angular,
      '@angular/compiler': item.angular,
      '@angular/core': item.angular,
      '@angular/forms': item.angular,
      '@angular/platform-browser': item.angular,
      '@hyalo/angular': item.hyalo,
      rxjs: '~7.8.0',
      tslib: '^2.3.0',
    },
    devDependencies: {
      '@angular/build': item.build,
      '@angular/cli': item.build,
      '@angular/compiler-cli': item.angular,
      typescript: item.ts,
    },
  });
  write('tsconfig.json', {
    compilerOptions: {
      strict: true,
      noUncheckedIndexedAccess: true,
      skipLibCheck: false,
      target: 'ES2022',
      module: 'preserve',
      experimentalDecorators: true,
      types: [],
    },
    angularCompilerOptions: { strictTemplates: true },
    files: ['src/main.ts'],
  });
  write('angular.json', {
    version: 1,
    projects: {
      app: {
        projectType: 'application',
        root: '',
        architect: {
          build: {
            builder: '@angular/build:application',
            options: {
              browser: 'src/main.ts',
              index: 'src/index.html',
              tsConfig: 'tsconfig.json',
              styles: ['src/styles.css'],
              statsJson: true,
              outputHashing: 'none',
              budgets: [],
            },
          },
        },
      },
    },
  });
  write(
    'src/index.html',
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Consumer</title></head><body><app-root></app-root></body></html>',
  );
  write('src/styles.css', "@import '@hyalo/angular/styles/hyalo.css';\n");
  write('src/main.ts', APP);
}

async function check([name, item]) {
  const dir = join(out, name);
  writeApp(dir, item);
  const install = item.pnpm
    ? await run(dir, [pnpm, 'install', '--ignore-scripts', '--config.minimumReleaseAge=0'])
    : await run(dir, [npmCli, 'install', '--ignore-scripts', '--no-audit', '--no-fund']);
  writeFileSync(join(dir, 'install.log'), install.log);
  if (install.code) return { name, install: 'failed' };
  const build = await run(dir, ['node_modules/@angular/cli/bin/ng.js', 'build']);
  writeFileSync(join(dir, 'build.log'), build.log);
  if (build.code) return { name, install: 'ok', build: 'failed' };

  // Angular 22 writes a separate file for the browser build.
  const stats = readdirSync(join(dir, 'dist/app')).find(
    (file) => /stats\.json$/u.test(file) && !file.includes('server'),
  );
  const { outputs } = JSON.parse(readFileSync(join(dir, 'dist/app', stats), 'utf8'));
  const groups = {};
  for (const [file, output] of Object.entries(outputs)) {
    if (!file.endsWith('.js')) continue;
    for (const [input, { bytesInOutput }] of Object.entries(output.inputs)) {
      const parts = input.split('node_modules/');
      const path = parts.at(-1);
      const key = parts.length > 1 ? path.split('/').slice(0, 2).join('/') : 'app';
      groups[key] = (groups[key] ?? 0) + bytesInOutput;
      if (/internal-|compat/u.test(input))
        groups['(compat files)'] =
          (groups['(compat files)'] ?? 0) + (/internal-/u.test(path) ? bytesInOutput : 0);
    }
  }
  const browser = join(dir, 'dist/app/browser');
  const js = readdirSync(browser)
    .filter((file) => file.endsWith('.js'))
    .map((file) => readFileSync(join(browser, file)));
  return {
    name,
    install: 'ok',
    build: 'ok',
    raw: js.reduce((sum, data) => sum + data.length, 0),
    gzip: js.reduce((sum, data) => sum + gzipSync(data).length, 0),
    groups,
  };
}

const only = process.argv.slice(4);
const cases = Object.entries(CASES).filter(
  ([name, item]) => (!only.length || only.includes(name)) && (!item.pnpm || pnpm),
);
const results = await Promise.all(cases.map(check));
server.close();
writeFileSync(join(out, 'results.json'), JSON.stringify(results, null, 2));
if (!results.length) throw new Error('No case was selected.');
for (const { name, install, build } of results) {
  const failed = install !== 'ok' ? 'install' : build !== 'ok' ? 'build' : undefined;
  if (failed === EXPECTED[name]) continue;
  console.error(`${name}: failed step ${failed ?? 'none'}, expected ${EXPECTED[name] ?? 'none'}`);
  process.exitCode = 1;
}
if (!pnpm) console.warn('PNPM_CLI is not set, so the pnpm cases were skipped.');
for (const { groups, ...result } of results) {
  console.log(JSON.stringify(result));
  if (groups)
    console.log(
      '   ',
      Object.entries(groups)
        .sort((a, b) => b[1] - a[1])
        .map(([key, size]) => `${key} ${size}`)
        .join(', '),
    );
}

// Fresh consumer smoke test. No project node_modules or lockfile is modified.
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  existsSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const root = resolve('.');
const npmCli =
  process.env.npm_execpath ?? join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js');
assert.ok(
  existsSync(npmCli),
  'Run this check with npm run check:consumer so npm_execpath is known',
);
const archive = process.argv[2] ? resolve(process.argv[2]) : undefined;
const dir = mkdtempSync(join(tmpdir(), 'hyalo-consumer-'));
const run = (command, args) => {
  const result = spawnSync(process.execPath, command === 'npm' ? [npmCli, ...args] : args, {
    cwd: dir,
    encoding: 'utf8',
    shell: false,
  });
  if (result.status !== 0) throw new Error(`${command} failed\n${result.stdout}\n${result.stderr}`);
  return result.stdout;
};
try {
  let filename;
  if (archive) {
    filename = 'hyalo-under-test.tgz';
    copyFileSync(archive, join(dir, filename));
  } else {
    [{ filename }] = JSON.parse(
      run('npm', ['pack', resolve('dist/hyalo'), '--json', '--pack-destination', dir]),
    );
  }
  const dependencies = {};
  for (const name of [
    '@angular/core',
    '@angular/common',
    '@angular/compiler',
    '@angular/compiler-cli',
    '@angular/forms',
    '@angular/platform-browser',
    '@angular/aria',
    '@angular/cdk',
    'rxjs',
    'typescript',
  ]) {
    dependencies[name] = JSON.parse(
      readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8'),
    ).version;
  }
  dependencies['@hyalo/angular'] = `file:./${filename}`;
  writeFileSync(
    join(dir, 'package.json'),
    JSON.stringify({ private: true, type: 'module', dependencies }),
  );
  console.log(
    run('npm', ['install', '--omit=optional', '--ignore-scripts', '--no-audit', '--no-fund']),
  );
  for (const name of [
    '@angular/router',
    'gsap',
    'chart.js',
    'highlight.js',
    'jalaali-js',
    'three',
    '@tiptap/core',
    '@fullcalendar/core',
    'luxon',
  ]) {
    assert.equal(
      existsSync(join(dir, 'node_modules', name)),
      false,
      `Unexpected optional engine: ${name}`,
    );
  }
  writeFileSync(
    join(dir, 'main.ts'),
    `
import { Component, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { provideHyalo } from '@hyalo/angular/core';
import { HyButton } from '@hyalo/angular/button';
import { HySelect } from '@hyalo/angular/select';
import { HySparkline } from '@hyalo/angular/sparkline';
import { HyDatePicker, HyGregorianDateAdapter } from '@hyalo/angular/dates';
@Component({selector:'consumer-root',imports:[FormField,HyButton,HySelect,HySparkline,HyDatePicker],template:'<button hyButton>Continue</button><hy-select [options]="options" [formField]="field.choice" /><hy-date-picker [adapter]="calendar" /><hy-sparkline label="Trend" [data]="[1,2,3]" />'})
export class Consumer { readonly calendar = new HyGregorianDateAdapter(); readonly options=[{value:0,label:'Zero'},{value:1,label:'One'}]; readonly field=form(signal({choice:null as number|null})); }
export const providers=provideHyalo();
`,
  );
  writeFileSync(
    join(dir, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        target: 'ES2022',
        module: 'ES2022',
        moduleResolution: 'bundler',
        strict: true,
        experimentalDecorators: true,
        skipLibCheck: true,
        outDir: './out',
      },
      angularCompilerOptions: { strictTemplates: true },
      files: ['main.ts'],
    }),
  );
  console.log(
    run('node', [
      'node_modules/@angular/compiler-cli/bundles/src/bin/ngc.js',
      '-p',
      'tsconfig.json',
    ]),
  );
  writeFileSync(
    join(dir, 'smoke.mjs'),
    `import '@angular/compiler';
for(const entry of ['core','button','select','sparkline','dates','dates-gregorian','date-time-picker','blocks']) {
  const module=await import('@hyalo/angular/'+entry);
  if(!Object.keys(module).length) throw new Error('Empty export '+entry);
  console.log('Loaded packed entry: '+entry);
}
`,
  );
  console.log(run('node', ['smoke.mjs']));
  console.log(
    'Fresh packed-consumer compile and imports passed without Router or optional engines.',
  );
  const routerVersion = JSON.parse(
    readFileSync(join(root, 'node_modules/@angular/router/package.json'), 'utf8'),
  ).version;
  console.log(
    run('npm', [
      'install',
      '--save-exact',
      '@angular/router@' + routerVersion,
      '--omit=optional',
      '--ignore-scripts',
      '--no-audit',
      '--no-fund',
    ]),
  );
  writeFileSync(
    join(dir, 'router-main.ts'),
    `
import { Component } from '@angular/core';
import { provideRouter } from '@angular/router';
import { HyBreadcrumb } from '@hyalo/angular/breadcrumb';
import { HyNavigationMenu } from '@hyalo/angular/navigation-menu';
import { HySidebarGroups } from '@hyalo/angular/sidebar';
@Component({selector:'router-consumer',imports:[HyBreadcrumb,HyNavigationMenu,HySidebarGroups],template:'<hy-breadcrumb [items]="breadcrumbs"/><hy-navigation-menu [items]="navigation"/><hy-sidebar-groups [groups]="groups"/>'})
export class RouterConsumer {
  readonly breadcrumbs=[{label:'Home',commands:['/home']}];
  readonly navigation=[{id:'home',label:'Home',routerLink:['/home']}];
  readonly groups=[{id:'main',label:'Main',items:[{id:'home',label:'Home',routerLink:['/home']}]}];
}
export const providers=provideRouter([]);
`,
  );
  const config = JSON.parse(readFileSync(join(dir, 'tsconfig.json'), 'utf8'));
  config.files = ['router-main.ts'];
  writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify(config));
  console.log(
    run('node', [
      'node_modules/@angular/compiler-cli/bundles/src/bin/ngc.js',
      '-p',
      'tsconfig.json',
    ]),
  );
  writeFileSync(
    join(dir, 'router-smoke.mjs'),
    `
import '@angular/compiler';
import '@angular/router';
for(const entry of ['breadcrumb','navigation-menu','sidebar','tabs']) {
  const module=await import('@hyalo/angular/'+entry);
  if(!Object.keys(module).length) throw new Error('Empty router-aware export '+entry);
  console.log('Loaded router-capable packed entry: '+entry);
}
`,
  );
  console.log(run('node', ['router-smoke.mjs']));
  console.log(
    'Fresh packed Router consumer compile and imports passed with the explicit optional peer.',
  );
} finally {
  rmSync(dir, { recursive: true, force: true });
}

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const requireFromCli = createRequire(import.meta.resolve('@angular/cli/package.json'));
const { HostTree } = requireFromCli('@angular-devkit/schematics');
const { SchematicTestRunner } = requireFromCli('@angular-devkit/schematics/testing');

const manifestUrl = new URL('../projects/hyalo/package.json', import.meta.url);
const manifest = JSON.parse(readFileSync(manifestUrl, 'utf8'));
const collection = fileURLToPath(new URL(manifest.schematics, manifestUrl));
const stylesheet = 'node_modules/@hyalo/angular/styles/hyalo.css';

function application(buildOptions = {}) {
  return {
    root: '',
    projectType: 'application',
    architect: { build: { builder: '@angular/build:application', ...buildOptions } },
  };
}

function workspace(projects) {
  const tree = new HostTree();
  tree.create('/angular.json', JSON.stringify({ version: 1, projects }, null, 2));
  return tree;
}

function runSchematic(tree, options = {}) {
  const runner = new SchematicTestRunner(manifest.name, collection);
  return runner.runSchematic('ng-add', options, tree);
}

test('adds the stylesheet to the only application and is idempotent', async () => {
  const tree = workspace({ app: application() });
  const firstRun = await runSchematic(tree);
  assert.deepEqual(firstRun.readJson('/angular.json').projects.app.architect.build.options.styles, [
    stylesheet,
  ]);

  const secondRun = await runSchematic(firstRun);
  assert.equal(secondRun.readContent('/angular.json'), firstRun.readContent('/angular.json'));
});

test('updates styles for the selected application and its configuration overrides', async () => {
  const coreStyle = { input: './node_modules/@hyalo/angular/styles/hyalo-core.css' };
  const other = application({ options: { styles: ['src/other.css'] } });
  const app = application({
    options: { styles: ['src/styles.css'] },
    configurations: {
      production: { styles: ['src/production.css'] },
      staging: { styles: [coreStyle, 'src/staging.css'] },
      development: { optimization: false },
    },
  });

  const result = await runSchematic(workspace({ app, other }), { project: 'app' });
  const projects = result.readJson('/angular.json').projects;
  assert.deepEqual(projects.other, other);
  assert.deepEqual(projects.app.architect.build, {
    ...app.architect.build,
    options: { styles: [stylesheet, 'src/styles.css'] },
    configurations: {
      production: { styles: [stylesheet, 'src/production.css'] },
      staging: { styles: [coreStyle, 'src/staging.css'] },
      development: { optimization: false },
    },
  });
});

test('requires a valid project selection when multiple applications exist', async () => {
  const tree = workspace({ app: application(), other: application() });
  await assert.rejects(runSchematic(tree), /Select an Angular application with --project/);
  await assert.rejects(runSchematic(tree, { project: 'missing' }), /is not an Angular application/);
});

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const cli = createRequire(import.meta.resolve('@angular/cli/package.json'));
const { HostTree } = cli('@angular-devkit/schematics');
const { SchematicTestRunner } = cli('@angular-devkit/schematics/testing');
const { buildTheme } = require('../projects/hyalo/schematics/theme/generator.cjs');
const collection = fileURLToPath(
  new URL('../projects/hyalo/schematics/collection.json', import.meta.url),
);

const theme = {
  version: 1,
  name: 'night-garden',
  light: { primary: '#196B4D' },
  dark: { primary: '#87D8B5' },
  material: 'solid',
  density: 'compact',
  radius: { medium: 12 },
};
function workspace() {
  const tree = new HostTree();
  tree.create(
    '/angular.json',
    JSON.stringify({
      version: 1,
      projects: {
        app: {
          root: '',
          projectType: 'application',
          architect: {
            build: {
              builder: '@angular/build:application',
              options: { styles: ['src/styles.css'] },
              configurations: {
                production: { styles: ['src/prod.css'] },
                development: { optimization: false },
              },
            },
          },
        },
      },
    }),
  );
  return tree;
}
function generate(tree, options) {
  return new SchematicTestRunner('Hyalo', collection).runSchematic('theme', options, tree);
}
test('versioned schema generates deterministic normalized JSON and scoped token CSS', () => {
  const result = buildTheme(theme);
  assert.deepEqual(buildTheme(JSON.parse(result.json)), result);
  assert.match(result.css, /--hy-primary: light-dark\(#196b4d, #87d8b5\)/);
  assert.match(result.css, /html:root\[data-hy-custom-theme='night-garden'\]/);
  assert.match(result.css, /--hy-radius-m: 12px;/);
  assert.match(result.css, /--hy-danger-wash:/);
  assert.match(result.css, /--hy-density-space-2: var\(--hy-space-1\)/);
  assert.match(result.css, /backdrop-filter: none/);
  assert.match(result.css, /prefers-contrast: more/);
});
test('rejects unknown tokens, malformed colors, unsupported versions and CSS injection', () => {
  for (const bad of [
    { ...theme, version: 2 },
    { ...theme, name: "bad']" },
    { ...theme, light: { unknown: '#abcdef' } },
    { ...theme, light: { primary: '#abc' } },
    { ...theme, typography: { body: 'foo; color:red' } },
    { ...theme, radius: { small: -1 } },
    { ...theme, density: 'giant' },
    { ...theme, material: 'other' },
  ])
    assert.throws(() => buildTheme(bad), /Hyalo theme:/);
});
test('warns on specific low-contrast pairs without discarding the theme', () => {
  const result = buildTheme({
    ...theme,
    light: { ink: '#ffffff', bg: '#ffffff', primary: '#ffffff', primaryInk: '#ffffff' },
  });
  assert.ok(result.warnings.some((warning) => warning.startsWith('light ink/bg: 1.00')));
  assert.ok(
    result.warnings.some((warning) => warning.startsWith('light primaryInk/primary: 1.00')),
  );
});
test('schematic generates exact files, wires only when requested and reruns idempotently', async () => {
  const tree = workspace();
  tree.create('/source.json', JSON.stringify(theme));
  const options = {
    config: 'source.json',
    cssPath: 'src/ui/brand.css',
    jsonPath: 'src/ui/brand.json',
    wire: true,
  };
  const output = await generate(tree, options);
  assert.equal(output.readContent('/src/ui/brand.css'), buildTheme(theme).css);
  assert.deepEqual(output.readJson('/src/ui/brand.json'), buildTheme(theme).spec);
  const build = output.readJson('/angular.json').projects.app.architect.build;
  assert.deepEqual(build.options.styles, ['src/styles.css', 'src/ui/brand.css']);
  assert.deepEqual(build.configurations.production.styles, ['src/prod.css', 'src/ui/brand.css']);
  assert.deepEqual(build.configurations.development, { optimization: false });
  const rerun = await generate(output, options);
  assert.equal(rerun.readContent('/angular.json'), output.readContent('/angular.json'));
});
test('flags work without workspace wiring, refuse existing changed files and unsafe paths', async () => {
  const tree = workspace();
  const original = tree.read('/angular.json').toString();
  const output = await generate(tree, {
    name: 'sample',
    lightPrimary: '#123456',
    outputPath: 'theme',
  });
  assert.match(output.readContent('/theme/sample.css'), /#123456/);
  assert.equal(output.readContent('/angular.json'), original);
  await assert.rejects(
    generate(output, { name: 'sample', lightPrimary: '#ffffff', outputPath: 'theme' }),
    /refusing to overwrite/,
  );
  await assert.rejects(
    generate(tree, { name: 'sample', outputPath: '../outside' }),
    /workspace-relative/,
  );
  await assert.rejects(
    generate(tree, { name: 'sample', cssPath: 'src/unsafe.js' }),
    /expected a .css path/,
  );
});

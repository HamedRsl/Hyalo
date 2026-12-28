import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import ts from 'typescript';

const docsAppDir = resolve('projects/docs/src/app');
const routesSource = readFileSync(resolve(docsAppDir, 'app.routes.ts'), 'utf8');
const componentsBlock = routesSource.slice(
  routesSource.indexOf("path: 'components'"),
  routesSource.lastIndexOf('],'),
);

const dedicatedPages = [
  ...componentsBlock.matchAll(/path:\s*'([^']+)'[^}]*import\('\.\/pages\/([^']+)'\)/g),
]
  .map(([, routePath, pageFile]) => ({ routePath, pageFile }))
  .filter(({ pageFile }) => pageFile !== 'components' && pageFile !== 'extensions');

const extensionFeatures = [
  ...componentsBlock.matchAll(/data:\s*\{\s*feature:\s*'([^']+)'\s*\}/g),
].map(([, feature]) => feature);

const navSource = ts.transpileModule(readFileSync(resolve(docsAppDir, 'nav.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { COMPONENT_CATEGORIES, COMPONENT_NAV_GROUPS, NAV } = await import(
  'data:text/javascript,' + encodeURIComponent(navSource)
);

const tokensSource = ts.transpileModule(readFileSync(resolve(docsAppDir, 'tokens.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { COMPONENT_TOKENS, COMPONENT_TOKEN_PAGES } = await import(
  'data:text/javascript,' + encodeURIComponent(tokensSource)
);

test('every dedicated component page renders docs-import and docs-api-table', () => {
  assert.ok(
    dedicatedPages.length >= 93,
    `Expected at least 93 dedicated pages, got ${dedicatedPages.length}`,
  );
  const missingImport = [];
  const missingApi = [];
  for (const { pageFile } of dedicatedPages) {
    const html = readFileSync(resolve(docsAppDir, `pages/${pageFile}.html`), 'utf8');
    if (!html.includes('<docs-import')) missingImport.push(pageFile);
    if (!html.includes('<docs-api-table')) missingApi.push(pageFile);
  }
  assert.deepEqual(missingImport, [], `Missing <docs-import>: ${missingImport.join(', ')}`);
  assert.deepEqual(missingApi, [], `Missing <docs-api-table>: ${missingApi.join(', ')}`);
});

test('every shared extension component route renders docs-import and docs-api-table', () => {
  assert.equal(extensionFeatures.length, 5);
  const html = readFileSync(resolve(docsAppDir, 'pages/extensions.html'), 'utf8');
  for (const feature of extensionFeatures) {
    const marker = `@case ('${feature}')`;
    const start = html.indexOf(marker);
    assert.notEqual(start, -1, `Missing ${marker} in extensions.html`);
    const nextCase = html.indexOf('@case (', start + marker.length);
    const nextDefault = html.indexOf('@default', start + marker.length);
    const end = nextCase !== -1 ? nextCase : nextDefault;
    const block = html.slice(start, end);
    assert.ok(block.includes('<docs-import'), `Extension ${feature} missing <docs-import>`);
    assert.ok(block.includes('<docs-api-table'), `Extension ${feature} missing <docs-api-table>`);
  }
});

test('every component in NAV has a valid category and appears in COMPONENT_NAV_GROUPS', () => {
  const valid = new Set(COMPONENT_CATEGORIES);
  const componentItems = (NAV.find((group) => group.title === 'Components')?.items ?? []).filter(
    (item) => item.path !== '/components',
  );
  const uncategorized = componentItems
    .filter((item) => !item.category || !valid.has(item.category))
    .map((item) => item.path);
  assert.deepEqual(uncategorized, [], `Uncategorized components: ${uncategorized.join(', ')}`);
  const groupedPaths = COMPONENT_NAV_GROUPS.flatMap((group) =>
    group.items.map((item) => item.path),
  );
  assert.equal(groupedPaths.length, componentItems.length);
});

test('every COMPONENT_TOKENS group is rendered via docs-tokens on its documented page', () => {
  const routeToPage = new Map(
    dedicatedPages.map(({ routePath, pageFile }) => [`/components/${routePath}`, pageFile]),
  );
  const missing = [];
  for (const group of Object.keys(COMPONENT_TOKENS)) {
    const { path } = COMPONENT_TOKEN_PAGES[group];
    const pageFile = routeToPage.get(path) ?? 'extensions';
    const html = readFileSync(resolve(docsAppDir, `pages/${pageFile}.html`), 'utf8');
    if (!html.includes('<docs-tokens') || !html.includes(`'${group}'`)) {
      missing.push(`${group} -> ${path} (${pageFile}.html)`);
    }
  }
  assert.deepEqual(missing, [], `Missing <docs-tokens>: ${missing.join(', ')}`);
});

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { inspectRelease, previousVersion } from './npm-release.mjs';

const manifest = { name: '@hyalo/angular', version: '0.7.0' };
const missing = async () => ({ status: 404 });

test('skips unchanged versions and branch creation without querying npm', async () => {
  const unexpected = () => assert.fail('Registry lookup was not needed');
  assert.equal((await inspectRelease('0.7.0', manifest, unexpected)).publish, false);
  assert.equal((await inspectRelease(null, manifest, unexpected)).publish, false);
  assert.equal(previousVersion('0'.repeat(40)), null);
});

test('rejects invalid prior commits and invalid manifest data', async () => {
  assert.throws(() => previousVersion('HEAD'), /previous main commit SHA/);
  await assert.rejects(inspectRelease(undefined, manifest, missing), /Missing previous/);
  await assert.rejects(
    inspectRelease('0.6.0', { ...manifest, name: 'other' }, missing),
    /valid @hyalo\/angular/,
  );
});

test('publishes an unpublished changed version to latest', async () => {
  const result = await inspectRelease('0.6.0', manifest, async (url) => {
    assert.equal(url, 'https://registry.npmjs.org/%40hyalo%2Fangular/0.7.0');
    return { status: 404 };
  });
  assert.deepEqual(result, { publish: true, tag: 'latest' });
});

test('publishes a prerelease to next without mistaking build metadata for one', async () => {
  const pre = await inspectRelease('0.6.0', { ...manifest, version: '0.7.0-rc.1' }, missing);
  const build = await inspectRelease('0.6.0', { ...manifest, version: '0.7.0+build-1' }, missing);
  assert.deepEqual(pre, { publish: true, tag: 'next' });
  assert.deepEqual(build, { publish: true, tag: 'latest' });
});

test('skips a previously published version', async () => {
  const known = async () => ({ status: 200, json: async () => manifest });
  const result = await inspectRelease('0.6.0', manifest, known);
  assert.equal(result.publish, false);
  assert.match(result.reason, /already published/);
});

test('fails closed on registry and unexpected metadata errors', async () => {
  for (const status of [401, 403, 429, 500, 503]) {
    await assert.rejects(
      inspectRelease('0.6.0', manifest, async () => ({ status })),
      new RegExp(`HTTP ${status}`),
    );
  }
  await assert.rejects(
    inspectRelease('0.6.0', manifest, async () => ({ status: 200, json: async () => ({}) })),
    /unexpected metadata/,
  );
});

test('explicitly retries an unpublished matching version without a version bump', async () => {
  const result = await inspectRelease(null, manifest, missing, manifest.version);
  assert.deepEqual(result, { publish: true, tag: 'latest' });
});

test('manual retry requires an exact manifest version before querying npm', async () => {
  const unexpected = () => assert.fail('Registry lookup was not needed');
  for (const version of ['', '0.6.0', '0.7.1']) {
    await assert.rejects(
      inspectRelease(null, manifest, unexpected, version),
      /match the package manifest/,
    );
  }
});

test('manual retry cannot republish an existing version or bypass a registry failure', async () => {
  const known = async () => ({ status: 200, json: async () => manifest });
  const result = await inspectRelease(null, manifest, known, manifest.version);
  assert.equal(result.publish, false);
  assert.match(result.reason, /already published/);
  await assert.rejects(
    inspectRelease(null, manifest, async () => ({ status: 503 }), manifest.version),
    /HTTP 503/,
  );
});

test('manual release CLI refuses non-main refs before any registry request', () => {
  const result = spawnSync(process.execPath, ['tools/npm-release.mjs'], {
    env: {
      ...process.env,
      GITHUB_EVENT_NAME: 'workflow_dispatch',
      GITHUB_REF: 'refs/heads/develop',
      RETRY_VERSION: '0.9.0',
    },
    encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /manual release retry must run on main/);
});

test('manual release CLI refuses missing or stale requested versions on main', () => {
  const result = spawnSync(process.execPath, ['tools/npm-release.mjs'], {
    env: {
      ...process.env,
      GITHUB_EVENT_NAME: 'workflow_dispatch',
      GITHUB_REF: 'refs/heads/main',
      RETRY_VERSION: 'not-the-manifest',
    },
    encoding: 'utf8',
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Retry version must match the package manifest/);
});

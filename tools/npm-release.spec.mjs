import assert from 'node:assert/strict';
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

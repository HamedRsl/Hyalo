import assert from 'node:assert/strict';
import { test } from 'node:test';
import { angularDocsArgs, hostedBase } from './build-hosted-docs.mjs';

test('defaults to the public site docs prefix and uses the Angular production CLI', () => {
  assert.equal(hostedBase(), '/docs/');
  assert.deepEqual(angularDocsArgs(hostedBase()), [
    'build',
    'docs',
    '--configuration=production',
    '--base-href',
    '/docs/',
  ]);
});

test('accepts a site-local custom prefix and normalizes its trailing slash', () => {
  assert.equal(hostedBase([], '/manual'), '/manual/');
  assert.equal(hostedBase(['--base-href', '/portal/docs'], '/ignored/'), '/portal/docs/');
  assert.equal(hostedBase(['--base-href=/']), '/');
});

test('rejects external URLs, ambiguous prefixes, traversal and unexpected CLI options', () => {
  for (const invalid of [
    'https://other.invalid/',
    '//other.invalid/',
    '/a//b',
    '/a/../b',
    '/%2e/',
    '/a?x=1',
    '/a#x',
  ])
    assert.throws(() => hostedBase([], invalid));
  assert.throws(() => hostedBase(['--watch']));
});

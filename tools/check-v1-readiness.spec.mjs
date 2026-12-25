import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assessReadiness } from './check-v1-readiness.mjs';

const ledger = () =>
  JSON.parse(readFileSync(new URL('../docs/v1-device-acceptance.json', import.meta.url), 'utf8'));
const evidence = {
  kind: 'physical',
  device: 'Example device',
  os: 'Example OS',
  browser: 'Example browser',
  build: 'test-fixture-sha',
  testDate: '2026-12-25',
  actual: 'Expected behavior observed',
  artifact: 'fixture-only.txt',
};

test('requires complete physical verification rather than treating pending or failed as ready', () => {
  const data = ledger();
  for (const check of data.checks) Object.assign(check, { status: 'pending', evidence: undefined });
  assert.equal(assessReadiness(data).ready, false);
  for (const check of data.checks) Object.assign(check, { status: 'passed', evidence });
  assert.equal(assessReadiness(data).ready, true);
  data.checks[0].status = 'failed';
  assert.equal(assessReadiness(data).ready, false);
});

test('rejects a claim based on emulation or missing physical evidence', () => {
  const data = ledger();
  Object.assign(data.checks[0], { status: 'passed', evidence: { ...evidence, kind: 'emulated' } });
  assert.throws(() => assessReadiness(data), /Physical evidence is incomplete/);
  data.checks[0].evidence = { ...evidence, artifact: '' };
  assert.throws(() => assessReadiness(data), /Physical evidence is incomplete/);
});

test('rejects removal, duplicate or relabeling of a required issue check', () => {
  const missing = ledger();
  missing.checks.pop();
  assert.throws(() => assessReadiness(missing), /Required acceptance checks missing/);
  const duplicate = ledger();
  duplicate.checks.push(duplicate.checks[0]);
  assert.throws(() => assessReadiness(duplicate), /duplicate/);
  const wrongIssue = ledger();
  wrongIssue.checks[0].issue = 77;
  assert.throws(() => assessReadiness(wrongIssue), /incorrectly linked/);
});

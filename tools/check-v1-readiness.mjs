import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

// Keep the physical acceptance gate distinct from browser emulation and unit tests.
// A recorded result must identify the actual test environment and a reproducible artifact.
const required = new Map([
  ['ios-voiceover', 75],
  ['android-talkback', 75],
  ['desktop-screen-reader', 75],
  ['physical-ime', 75],
  ['mobile-performance', 75],
  ['ios-keyboard-overlays', 77],
  ['android-keyboard-overlays', 77],
  ['physical-sheet-gestures', 78],
  ['physical-workspace', 85],
]);
const evidenceFields = ['device', 'os', 'browser', 'build', 'testDate', 'actual', 'artifact'];
const text = (value) => typeof value === 'string' && value.trim().length > 0;

export function assessReadiness(ledger) {
  if (ledger?.schemaVersion !== 1 || !Array.isArray(ledger.checks)) {
    throw new Error('Unsupported or malformed v1 device acceptance ledger.');
  }
  const checks = new Map();
  for (const check of ledger.checks) {
    if (
      !required.has(check?.id) ||
      required.get(check.id) !== check.issue ||
      checks.has(check.id)
    ) {
      throw new Error(`Unknown, duplicate or incorrectly linked acceptance check: ${check?.id}`);
    }
    if (!text(check.scenario) || !['pending', 'passed', 'failed'].includes(check.status)) {
      throw new Error(`Invalid acceptance status or scenario: ${check.id}`);
    }
    if (check.status !== 'pending') {
      if (
        check.evidence?.kind !== 'physical' ||
        evidenceFields.some((field) => !text(check.evidence?.[field]))
      ) {
        throw new Error(`Physical evidence is incomplete for ${check.id}.`);
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(check.evidence.testDate)) {
        throw new Error(`Invalid test date for ${check.id}. Use YYYY-MM-DD.`);
      }
    }
    checks.set(check.id, check);
  }
  const missing = [...required.keys()].filter((id) => !checks.has(id));
  if (missing.length) throw new Error(`Required acceptance checks missing: ${missing.join(', ')}`);
  const pending = [...checks.values()].filter((check) => check.status === 'pending');
  const failed = [...checks.values()].filter((check) => check.status === 'failed');
  return {
    ready: !pending.length && !failed.length,
    total: checks.size,
    passed: checks.size - pending.length - failed.length,
    pending,
    failed,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const ledger = JSON.parse(
    readFileSync(new URL('../docs/v1-device-acceptance.json', import.meta.url), 'utf8'),
  );
  const report = assessReadiness(ledger);
  console.log(
    `Hyalo v1 physical acceptance: ${report.passed}/${report.total} passed; ${report.pending.length} pending; ${report.failed.length} failed.`,
  );
  for (const check of [...report.pending, ...report.failed])
    console.log(`- #${check.issue} [${check.status}] ${check.scenario}`);
  if (!report.ready)
    console.log('Physical acceptance is not ready. Automated tests do not satisfy these checks.');
  if (process.argv.includes('--strict') && !report.ready) process.exitCode = 1;
}

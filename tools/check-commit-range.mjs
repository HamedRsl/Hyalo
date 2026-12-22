// Validate all newly introduced commits, without rewriting published history.
import { execFileSync } from 'node:child_process';
import lint from '@commitlint/lint';
import load from '@commitlint/load';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const [base, head] = process.argv.slice(2);
if (![base, head].every((ref) => /^[a-f0-9]{40}$/i.test(ref ?? ''))) {
  throw new Error('Expected base and head commit SHAs.');
}

// The published 0.8.0 main history predates the new CI gate and must be
// synchronized to develop without rewriting published commits.
const publishedBaseline = '8d01ef1dcbecdd0c5223719c9d864b4cb7becde7';
// Explicit immutable pre-gate commits from the reviewed locale/harness PRs.
// Only their length findings are grandfathered. Type and subject remain checked.
const legacyLength = new Set([
  'a8c76a5bdb271787e762ee3d8be0e4e82160dd59',
  '0748f3a56586e558ca54254ea5e9803416b2bca9',
  'e2ca67bd108d7103cff06a8809200834c24256c8',
  'c45e94fb11bbf03073bfd85f63f9ab5ff0ff1f55',
  '81141a2e11c72947279ea9be816ba96bb0808b7d',
  '6d921b150ff1a579c8c69491ec12de4aaf5d39f8',
  'f969f4947c98049d5a05dd3fdd945ea9fec84acd',
]);
const commits = git('rev-list', head, '^' + base, '^' + publishedBaseline)
  .split(/\s+/)
  .filter(Boolean);
const config = await load({}, { cwd: process.cwd() });
let errors = 0;
for (const sha of commits) {
  const message = git('show', '-s', '--format=%B', sha);
  const result = await lint(message, config.rules, {
    parserOpts: config.parserPreset?.parserOpts,
    plugins: config.plugins,
    ignores: config.ignores,
    defaultIgnores: config.defaultIgnores,
  });
  const findings = result.errors.filter(
    (finding) =>
      !(
        legacyLength.has(sha) &&
        ['header-max-length', 'body-max-line-length'].includes(finding.name)
      ),
  );
  for (const finding of findings) {
    console.error(sha.slice(0, 7) + ': ' + finding.name + ': ' + finding.message);
    errors++;
  }
}
if (errors) process.exitCode = 1;
else console.log('Validated ' + commits.length + ' introduced commit messages.');

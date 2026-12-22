import { execFileSync } from 'node:child_process';
import { check, getFileInfo, resolveConfig } from 'prettier';

const git = (...args) =>
  execFileSync('git', args, { input: '', encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });

const [base, head] = process.argv.slice(2);
const staged = !base || base === '--staged';
if (!staged && ![base, head].every((ref) => /^[a-f0-9]{40}$/i.test(ref))) {
  throw new Error('Expected base and head commit SHAs or --staged');
}

// The first push of a branch has no previous tip.
const range = staged
  ? ['--cached']
  : /^0+$/.test(base)
    ? [git('hash-object', '-w', '-t', 'tree', '--stdin').trim(), head]
    : [base + '...' + head];
const names = git('diff', '--name-only', '--diff-filter=ACMR', '-z', ...range, '--');
let failures = 0;
for (const path of names.split('\0').filter(Boolean)) {
  const info = await getFileInfo(path, { ignorePath: ['.gitignore', '.prettierignore'] });
  if (info.ignored || !info.inferredParser) continue;
  // A partially staged file can differ from the working copy.
  const source = git('show', (staged ? ':' : head + ':') + path);
  const options = await resolveConfig(path);
  if (!(await check(source, { ...options, filepath: path }))) {
    console.error(path);
    failures++;
  }
}
if (failures) {
  console.error('Run Prettier on the listed files and stage the formatted changes.');
  process.exitCode = 1;
}

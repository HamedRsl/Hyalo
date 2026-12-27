// Fails when live docs templates or data arrays contain root-relative internal href or actionHref
// paths (which break when hosted under /docs/ or a subpath). Use Angular routerLink on native <a>
// elements, base-relative paths (without a leading `/`) for href/actionHref data, or document.baseURI.
import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const htmlRule = {
  pattern: /(?:\b|\[)(href|actionHref)\]?\s*=\s*(?:["']\/(?!\/)|"'(?:\/(?!\/))|'"(?:\/(?!\/)))/,
  message:
    'root-relative internal link in docs template; use routerLink or a base-relative path (no leading `/`)',
};

const tsRule = {
  pattern: /\b(href|actionHref)\s*:\s*['"]\/(?!\/)/,
  message:
    'root-relative internal link in docs data; use a base-relative path (no leading `/`) so <base href="/docs/"> resolves it',
};

/** Returns one message per line that breaks a rule. Comments and `root-href-ok` markers are skipped. */
export function findDocsLinkProblems(text, file = 'file.html') {
  const lines = text.split('\n');
  const rule = file.endsWith('.html') ? htmlRule : tsRule;
  const problems = [];
  lines.forEach((line, i) => {
    const previous = lines[i - 1] ?? '';
    if (line.includes('root-href-ok')) return;
    if (/^\s*(?:\/\/|<!--).*root-href-ok/.test(previous)) return;
    if (/^\s*(\/\/|\/\*|\*|<!--)/.test(line)) return;
    if (rule.pattern.test(line)) {
      problems.push(`${file}:${i + 1}: ${rule.message}: ${line.trim()}`);
    }
  });
  return problems;
}

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (name === 'node_modules' || name === 'examples' || name.startsWith('.')) continue;
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.(ts|html)$/.test(name) && !name.endsWith('.spec.ts')) yield path;
  }
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  const root = join('projects', 'docs', 'src', 'app');
  const problems = [];
  for (const file of files(root)) {
    if (file.split(sep).includes('examples')) continue;
    problems.push(...findDocsLinkProblems(readFileSync(file, 'utf8'), file));
  }
  for (const problem of problems) console.error(problem);
  if (problems.length) {
    console.error(
      `\n${problems.length} root-relative docs link problem${problems.length === 1 ? '' : 's'} found.`,
    );
    process.exit(1);
  }
}

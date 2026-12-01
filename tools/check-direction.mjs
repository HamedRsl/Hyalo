// Fails when library code reads a left or right arrow key, or detects RTL, on its own.
// Keyboard support in Persian and other RTL layouts depends on one shared helper
// (inlineArrowStep and isRtl in @hyalo/angular/core). Add `physical-ok` to the line,
// or to the line above it, when a physical direction is really meant, for example
// panning a zoomed image or code slots that are always left to right.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const keyBinding = {
  pattern: /keydown\.arrow(left|right)/i,
  message: 'left or right arrow key binding, handle the key with inlineArrowStep instead',
};
const rules = [
  {
    pattern: /['"`]Arrow(Left|Right)['"`]/,
    message: 'left or right arrow key, use inlineArrowStep from @hyalo/angular/core',
  },
  {
    pattern: /\.direction\s*===?\s*['"`]rtl['"`]|closest\(\s*['"`]\[dir/,
    message: 'own RTL check, use isRtl from @hyalo/angular/core',
  },
];

/** Returns one message per line that breaks a rule. Templates are checked for key bindings only, and comments are skipped. */
export function findDirectionProblems(text, file = 'file.ts') {
  const lines = text.split('\n');
  const checks = file.endsWith('.html') ? [keyBinding] : [...rules, keyBinding];
  const problems = [];
  lines.forEach((line, i) => {
    if (line.includes('physical-ok') || lines[i - 1]?.includes('physical-ok')) return;
    if (/^\s*(\/\/|\/\*|\*)/.test(line)) return;
    for (const rule of checks) {
      if (rule.pattern.test(line))
        problems.push(`${file}:${i + 1}: ${rule.message}: ${line.trim()}`);
    }
  });
  return problems;
}

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (name === 'node_modules' || name.startsWith('.')) continue;
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.(ts|html)$/.test(name) && !name.endsWith('.spec.ts')) yield path;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const helper = join('projects', 'hyalo', 'core', 'direction.ts');
  const problems = [];
  for (const file of files(join('projects', 'hyalo'))) {
    if (file === helper || file.split(sep).includes('testing')) continue;
    problems.push(...findDirectionProblems(readFileSync(file, 'utf8'), file));
  }
  for (const problem of problems) console.error(problem);
  if (problems.length) {
    console.error(
      `\n${problems.length} direction problem${problems.length === 1 ? '' : 's'} found.`,
    );
    process.exit(1);
  }
}

// Fails when library or docs code reads a left or right arrow key, or detects RTL, on its own.
// Keyboard support in Persian and other RTL layouts depends on one shared helper
// (inlineArrowStep and isRtl in @hyalo/angular/core). Add `physical-ok` to the line,
// or to the line above it, when a physical direction is really meant, for example
// panning a zoomed image or code slots that are always left to right.
import { readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const keyBinding = {
  pattern: /key(down|up)(\.[a-z]+)*\.arrow(left|right)/i,
  message: 'left or right arrow key binding, handle the key with inlineArrowStep instead',
};
const quotedKey = {
  pattern: /['"`]arrow(left|right)['"`]/i,
  message: 'left or right arrow key, use inlineArrowStep from @hyalo/angular/core',
};
const templateKey = {
  pattern: /'arrow(left|right)'/i,
  message: 'left or right arrow key in a template, use inlineArrowStep in the component',
};
const rules = [
  quotedKey,
  {
    pattern: /\bArrow(Left|Right)\s*:/,
    message:
      'left or right arrow key as an object key, use inlineArrowStep from @hyalo/angular/core',
  },
  {
    pattern: new RegExp(
      [
        /direction\s*[!=]==?\s*['"`](rtl|ltr)['"`]/.source,
        /['"`](rtl|ltr)['"`]\s*[!=]==?\s*\S*direction/.source,
        /getComputedStyle\([^)]*\)\.direction/.source,
        /getPropertyValue\(\s*['"`]direction['"`]/.source,
        /getAttribute\(\s*['"`]dir['"`]\s*\)/.source,
        /(closest|matches)\(\s*['"`][^'"`]*(\[dir|:dir\()/.source,
        /\.dir\s*[!=]==?\s*['"`]/.source,
      ].join('|'),
    ),
    message: 'own RTL check, use isRtl from @hyalo/angular/core',
  },
  {
    pattern: /\b(keyCode|which)\s*[!=]==?\s*(37|39)\b/,
    message: 'left or right arrow key code, use inlineArrowStep from @hyalo/angular/core',
  },
];

/** Returns one message per line that breaks a rule. Templates are checked for key bindings and key names only, and comments are skipped. */
export function findDirectionProblems(text, file = 'file.ts') {
  const lines = text.split('\n');
  const checks = file.endsWith('.html') ? [keyBinding, templateKey] : [...rules, keyBinding];
  const problems = [];
  lines.forEach((line, i) => {
    // A marker on the line itself, or on a comment line right above it.
    const previous = lines[i - 1] ?? '';
    if (line.includes('physical-ok')) return;
    if (/^\s*\/\/.*physical-ok/.test(previous)) return;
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

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
) {
  const helper = join('projects', 'hyalo', 'core', 'direction.ts');
  const problems = [];
  for (const root of [join('projects', 'hyalo'), join('projects', 'docs', 'src')]) {
    for (const file of files(root)) {
      if (file === helper || file.split(sep).includes('testing')) continue;
      problems.push(...findDirectionProblems(readFileSync(file, 'utf8'), file));
    }
  }
  for (const problem of problems) console.error(problem);
  if (problems.length) {
    console.error(
      `\n${problems.length} direction problem${problems.length === 1 ? '' : 's'} found.`,
    );
    process.exit(1);
  }
}

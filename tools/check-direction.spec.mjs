import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findDirectionProblems } from './check-direction.mjs';

test('flags left and right arrow keys and own RTL checks', () => {
  const problems = findDirectionProblems(
    [
      "if (event.key === 'ArrowRight') next++;",
      'const rtl = getComputedStyle(element).direction === "rtl";',
      'const rtl = element.closest(\'[dir="rtl"]\') !== null;',
    ].join('\n'),
  );
  assert.equal(problems.length, 3);
  assert.equal(
    findDirectionProblems('<button (keydown.arrowLeft)="previous()"></button>', 'a.html').length,
    1,
  );
});

test('allows the shared helper, other keys and marked physical lines', () => {
  const problems = findDirectionProblems(
    [
      'const step = inlineArrowStep(event.key, element);',
      "if (event.key === 'ArrowDown' || event.key === 'ArrowUp') move();",
      "const x = event.key === 'ArrowLeft' ? -1 : 0; // physical-ok",
      '// physical-ok: always left to right',
      "if (event.key === 'ArrowRight') next++;",
      ' * <hy-icon [icon]="ArrowRight" label="Next" />',
    ].join('\n'),
  );
  assert.deepEqual(problems, []);
  assert.deepEqual(findDirectionProblems('<hy-icon [icon]="ArrowRight" />', 'a.html'), []);
});

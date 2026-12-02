import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findDirectionProblems } from './check-direction.mjs';

test('flags left and right arrow keys and own RTL checks', () => {
  const problems = findDirectionProblems(
    [
      "if (event.key === 'ArrowRight') next++;",
      'const rtl = getComputedStyle(element).direction === "rtl";',
      'const rtl = element.closest(\'[dir="rtl"]\') !== null;',
      'const offsets = { ArrowLeft: -1, ArrowRight: 1 };',
      "if (event.key.toLowerCase() === 'arrowleft') back();",
      "if (getComputedStyle(element).direction !== 'ltr') flip();",
      "if (element.matches(':dir(rtl)')) flip();",
      "if (element.getAttribute('dir') === 'rtl') flip();",
      "if (document.dir === 'rtl') flip();",
      'const dir = getComputedStyle(el).direction;',
      "if ('rtl' === element.style.direction) flip();",
      "if (style.getPropertyValue('direction') === 'rtl') flip();",
      'if (el.matches(\'[dir="rtl"] *\')) flip();',
      'if (event.keyCode === 37) back();',
    ].join('\n'),
  );
  assert.equal(problems.length, 14);
  for (const template of [
    '<button (keydown.arrowLeft)="previous()"></button>',
    '<button (keydown.shift.arrowleft)="previous()"></button>',
    '<button (keyup.arrowRight)="next()"></button>',
    `<button (keydown)="$event.key === 'ArrowLeft' && previous()"></button>`,
  ]) {
    assert.equal(findDirectionProblems(template, 'a.html').length, 1, template);
  }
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
      "styles: [':host(:dir(rtl)) .icon { transform: scaleX(-1); }'],",
    ].join('\n'),
  );
  assert.deepEqual(problems, []);
  assert.deepEqual(findDirectionProblems('<hy-icon [icon]="ArrowRight" />', 'a.html'), []);
});

test('a marker on a line of code covers only that line', () => {
  const problems = findDirectionProblems(
    ['ArrowRight: [1, 0], // physical-ok', "if (event.key === 'ArrowLeft') back();"].join('\n'),
  );
  assert.equal(problems.length, 1);
});

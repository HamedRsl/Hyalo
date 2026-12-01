import { inlineArrowStep, isRtl } from './direction';

describe('direction helpers', () => {
  let root: HTMLElement;
  beforeEach(() => {
    root = document.createElement('div');
    document.body.append(root);
  });
  afterEach(() => root.remove());

  const place = (html: string) => {
    root.innerHTML = html;
    return root.querySelector<HTMLElement>('#target')!;
  };

  it('reads the computed direction, including a nested left-to-right region', () => {
    expect(isRtl(place('<p id="target"></p>'))).toBe(false);
    expect(isRtl(place('<div dir="rtl"><p id="target"></p></div>'))).toBe(true);
    expect(isRtl(place('<div dir="rtl"><div dir="ltr"><p id="target"></p></div></div>'))).toBe(
      false,
    );
    expect(isRtl(place('<div style="direction: rtl"><p id="target"></p></div>'))).toBe(true);
  });

  it('turns left and right into steps along the reading direction', () => {
    const ltr = place('<p id="target"></p>');
    expect([inlineArrowStep('ArrowRight', ltr), inlineArrowStep('ArrowLeft', ltr)]).toEqual([
      1, -1,
    ]);
    const rtl = place('<div dir="rtl"><p id="target"></p></div>');
    expect([inlineArrowStep('ArrowRight', rtl), inlineArrowStep('ArrowLeft', rtl)]).toEqual([
      -1, 1,
    ]);
  });

  it('returns 0 for other keys', () => {
    const element = place('<p id="target"></p>');
    expect(
      ['ArrowUp', 'ArrowDown', 'Home', 'Enter', ''].map((key) => inlineArrowStep(key, element)),
    ).toEqual([0, 0, 0, 0, 0]);
  });

  it('treats an element without a window as left to right', () => {
    const detached = document.implementation.createHTMLDocument('').createElement('p');
    Object.defineProperty(detached, 'ownerDocument', { value: { defaultView: null } });
    expect(isRtl(detached)).toBe(false);
    expect(inlineArrowStep('ArrowRight', detached)).toBe(1);
  });
});

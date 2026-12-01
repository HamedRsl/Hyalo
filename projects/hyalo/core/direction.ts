/**
 * Returns true when the element is laid out right to left. It reads the computed CSS
 * `direction`, so it follows `dir` attributes, nested `dir="ltr"` regions and CSS alike.
 * Without a window, for example during server rendering, it returns false.
 */
export function isRtl(element: Element): boolean {
  const view = element.ownerDocument?.defaultView;
  return view ? view.getComputedStyle(element).direction === 'rtl' : false;
}

/**
 * Turns a left or right arrow key into a step along the reading direction of the element:
 * `1` toward the end of the line (right in LTR, left in RTL), `-1` toward its start,
 * and `0` for any other key. Use it instead of comparing `ArrowLeft` or `ArrowRight`,
 * so a keyboard interaction works the same way in Persian and English layouts.
 */
export function inlineArrowStep(key: string, element: Element): -1 | 0 | 1 {
  const right = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
  if (right === 0) return 0;
  return isRtl(element) ? (-right as -1 | 1) : right;
}

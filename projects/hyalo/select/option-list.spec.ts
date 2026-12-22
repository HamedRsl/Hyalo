import { ɵoptionKey, ɵoptionRange } from './option-list';

it('distinguishes explicit key types and requires stable keys for functions', () => {
  expect(ɵoptionKey({ key: 1, value: 'a' })).not.toBe(ɵoptionKey({ key: '1', value: 'b' }));
  expect(() => ɵoptionKey({ value: () => 1 })).toThrow(/stable/);
});

it('bounds overscan after the option list shrinks', () => {
  expect(ɵoptionRange(0, true, 500, 20, 100)).toEqual({ start: 0, end: 0, total: 0 });
  expect(ɵoptionRange(10, true, 500, 20, 100)).toEqual({ start: 9, end: 10, total: 10 });
});

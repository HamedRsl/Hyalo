import { docsLandingPath } from './docs-hosting';

describe('hosted docs landing navigation', () => {
  it('returns to the site root for a normal docs mount or standalone docs', () => {
    expect(docsLandingPath('/docs/')).toBe('/');
    expect(docsLandingPath('/')).toBe('/');
    expect(docsLandingPath(null)).toBe('/');
  });

  it('respects the parent of a nested hosting mount', () => {
    expect(docsLandingPath('/product/docs/')).toBe('/product/');
    expect(docsLandingPath('/product/manual')).toBe('/product/');
  });

  it('never sends users to an external site or traversal path', () => {
    for (const input of [
      '//elsewhere.invalid/docs/',
      'https://elsewhere.invalid/',
      '/x/../docs/',
      '/%2e/docs/',
    ])
      expect(docsLandingPath(input)).toBe('/');
  });
});

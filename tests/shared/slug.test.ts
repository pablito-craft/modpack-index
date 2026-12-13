import { describe, expect, it } from 'vitest';
import { toPackId } from '../../src/shared/slug';

describe('toPackId', () => {
  it('uses the repository name', () => {
    expect(toPackId('pablito-craft/pablito-reborn')).toBe('pablito-reborn');
  });
  it('lowercases and replaces non alphanumerics with dashes', () => {
    expect(toPackId('x/Mine.Crossed_2')).toBe('mine-crossed-2');
  });
});

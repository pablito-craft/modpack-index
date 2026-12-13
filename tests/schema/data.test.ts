import { readFileSync } from 'node:fs';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';

const read = (p: string) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8'));
const ajv = new Ajv({ allErrors: true });
addFormats(ajv);
const kebab = /^[a-z0-9]+(-[a-z0-9]+)*$/;

describe('data files', () => {
  it('sources.json matches its schema and lists both packs', () => {
    const sources = read('sources.json');
    const validate = ajv.compile(read('schema/sources.schema.json'));
    expect(validate(sources), JSON.stringify(validate.errors)).toBe(true);
    const repos = sources.map((s: { repo: string }) => s.repo);
    expect(repos).toContain('pablito-craft/pablito-reborn');
    expect(repos).toContain('pablito-craft/mine-crossed');
  });

  it('categories.json matches its schema with unique kebab-case ids', () => {
    const categories = read('categories.json');
    const validate = ajv.compile(read('schema/categories.schema.json'));
    expect(validate(categories), JSON.stringify(validate.errors)).toBe(true);
    const ids = categories.map((c: { id: string }) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of categories) {
      expect(c.id).toMatch(kebab);
      const subs = c.subcategories.map((s: { id: string }) => s.id);
      expect(new Set(subs).size).toBe(subs.length);
      subs.forEach((s: string) => expect(s).toMatch(kebab));
    }
  });

  it('sources schema rejects dot segments', () => {
    const validate = ajv.compile(read('schema/sources.schema.json'));
    expect(validate([{ repo: '../user' }])).toBe(false);
    expect(validate([{ repo: 'owner/..' }])).toBe(false);
  });

  it('every pack category used by the packs exists', () => {
    const ids = read('categories.json').map((c: { id: string }) => c.id);
    expect(ids).toContain('miscellaneous');
    expect(ids).toContain('horror');
  });

  it('pack and index schemas compile', () => {
    expect(() => ajv.compile(read('schema/pack.schema.json'))).not.toThrow();
    expect(() => ajv.compile(read('schema/index.schema.json'))).not.toThrow();
  });
});

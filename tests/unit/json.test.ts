import { describe, expect, it } from 'vitest';
import { asBool, asString, asStringArray, extractJson } from '../../src/lib/json';

describe('extractJson', () => {
  it('parses plain JSON', () => {
    expect(extractJson('{"a":1}')).toEqual({ a: 1 });
  });

  it('reads the content of a Markdown fence', () => {
    expect(extractJson('Voici :\n```json\n{"prompt":"x"}\n```\nBonne création !')).toEqual({ prompt: 'x' });
  });

  it('finds the object inside surrounding prose', () => {
    expect(extractJson('Sure! {"a":{"b":[1,2]}} Hope it helps')).toEqual({ a: { b: [1, 2] } });
  });

  it('ignores braces inside strings', () => {
    expect(extractJson('note {"text":"a } brace and \\"quote\\" {","n":2} end')).toEqual({ text: 'a } brace and "quote" {', n: 2 });
  });

  it('repairs trailing commas', () => {
    expect(extractJson('{"list":["a","b",],"x":1,}')).toEqual({ list: ['a', 'b'], x: 1 });
  });

  it('rejects empty or object-less answers', () => {
    expect(() => extractJson('   ')).toThrow();
    expect(() => extractJson('no json here')).toThrow();
  });
});

describe('coercion helpers', () => {
  it('asString trims and converts scalars', () => {
    expect(asString('  hi ')).toBe('hi');
    expect(asString(3)).toBe('3');
    expect(asString(null, 'fallback')).toBe('fallback');
  });

  it('asBool understands strings', () => {
    expect(asBool(true)).toBe(true);
    expect(asBool('Oui')).toBe(true);
    expect(asBool('false')).toBe(false);
    expect(asBool(undefined)).toBe(false);
  });

  it('asStringArray accepts arrays and bullet lists', () => {
    expect(asStringArray(['a', ' ', 'b'])).toEqual(['a', 'b']);
    expect(asStringArray('- one\n• two\n3. three')).toEqual(['one', 'two', 'three']);
    expect(asStringArray(42)).toEqual([]);
  });
});

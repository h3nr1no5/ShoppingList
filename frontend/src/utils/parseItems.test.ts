import { describe, it, expect } from 'vitest';
import { parseItemNames } from './parseItems';

describe('parseItemNames', () => {
  it('returns empty array for empty input', () => {
    expect(parseItemNames('')).toEqual([]);
    expect(parseItemNames('   ')).toEqual([]);
  });

  it('returns a single item unchanged', () => {
    expect(parseItemNames('Apples')).toEqual(['Apples']);
  });

  it('splits on commas', () => {
    expect(parseItemNames('Apples, Bananas, Milk')).toEqual(['Apples', 'Bananas', 'Milk']);
  });

  it('splits on newlines', () => {
    expect(parseItemNames('Apples\nBananas\nMilk')).toEqual(['Apples', 'Bananas', 'Milk']);
  });

  it('splits on Windows newlines (CRLF)', () => {
    expect(parseItemNames('Apples\r\nBananas\r\nMilk')).toEqual(['Apples', 'Bananas', 'Milk']);
  });

  it('splits on semicolons', () => {
    expect(parseItemNames('Apples; Bananas; Milk')).toEqual(['Apples', 'Bananas', 'Milk']);
  });

  it('splits on mixed separators', () => {
    expect(parseItemNames('Apples, Bananas\nMilk; Bread')).toEqual(['Apples', 'Bananas', 'Milk', 'Bread']);
  });

  it('trims whitespace around tokens', () => {
    expect(parseItemNames('  Apples  ,  Bananas  ')).toEqual(['Apples', 'Bananas']);
  });

  it('drops empty tokens from consecutive separators', () => {
    expect(parseItemNames('Apples,, Bananas\n\nMilk')).toEqual(['Apples', 'Bananas', 'Milk']);
  });

  it('strips leading bullet markers', () => {
    expect(parseItemNames('- Apples\n* Bananas\n• Milk\n1. Bread\n2) Eggs')).toEqual([
      'Apples',
      'Bananas',
      'Milk',
      'Bread',
      'Eggs',
    ]);
  });

  it('dedupes case-insensitively keeping first-seen casing', () => {
    expect(parseItemNames('Apples, apples, APPLES, Bananas, bananas')).toEqual(['Apples', 'Bananas']);
  });

  it('preserves order of first occurrence', () => {
    expect(parseItemNames('Zebra, Apple, zebra, Banana')).toEqual(['Zebra', 'Apple', 'Banana']);
  });

  it('handles a name containing a comma (comma still splits)', () => {
    expect(parseItemNames('Salt, Pepper')).toEqual(['Salt', 'Pepper']);
  });
});

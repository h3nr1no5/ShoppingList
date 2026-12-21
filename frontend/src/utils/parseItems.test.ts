import { describe, it, expect } from 'vitest';
import { parseItemNames, parseItemEntries } from './parseItems';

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

describe('parseItemEntries', () => {
  it('returns entries with null quantity/unit when none present', () => {
    expect(parseItemEntries('Milk')).toEqual([
      { name: 'Milk', quantity: null, unit: null },
    ]);
  });

  it('extracts leading quantity + unit ("2 kg flour")', () => {
    expect(parseItemEntries('2 kg flour')).toEqual([
      { name: 'flour', quantity: 2, unit: 'kg' },
    ]);
  });

  it('extracts trailing quantity + unit ("flour 2 kg")', () => {
    expect(parseItemEntries('flour 2 kg')).toEqual([
      { name: 'flour', quantity: 2, unit: 'kg' },
    ]);
  });

  it('handles quantity glued to the unit ("2kg flour", "flour 500g")', () => {
    expect(parseItemEntries('2kg flour')).toEqual([
      { name: 'flour', quantity: 2, unit: 'kg' },
    ]);
    expect(parseItemEntries('flour 500g')).toEqual([
      { name: 'flour', quantity: 500, unit: 'g' },
    ]);
  });

  it('converts dkg to grams (1 dkg = 10 g)', () => {
    expect(parseItemEntries('50 dkg butter')).toEqual([
      { name: 'butter', quantity: 500, unit: 'g' },
    ]);
    expect(parseItemEntries('butter 5 dkg')).toEqual([
      { name: 'butter', quantity: 50, unit: 'g' },
    ]);
  });

  it('converts dl and ml to liters', () => {
    expect(parseItemEntries('3 dl milk')).toEqual([
      { name: 'milk', quantity: 0.3, unit: 'L' },
    ]);
    expect(parseItemEntries('milk 250 ml')).toEqual([
      { name: 'milk', quantity: 0.25, unit: 'L' },
    ]);
  });

  it('converts db to pcs', () => {
    expect(parseItemEntries('5 db alma')).toEqual([
      { name: 'alma', quantity: 5, unit: 'pcs' },
    ]);
  });

  it('converts ek (evőkanál) to liters and cleans trailing punctuation from the name', () => {
    expect(parseItemEntries('3 ek. kakaópor')).toEqual([
      { name: 'kakaópor', quantity: 0.045, unit: 'L' },
    ]);
    expect(parseItemEntries('3 ek rumaroma')).toEqual([
      { name: 'rumaroma', quantity: 0.045, unit: 'L' },
    ]);
  });

  it('converts tk (teáskanál) to liters', () => {
    expect(parseItemEntries('2 tk só')).toEqual([
      { name: 'só', quantity: 0.01, unit: 'L' },
    ]);
  });

  it('maps Hungarian countable units to pcs', () => {
    expect(parseItemEntries('2 csomag tészta')).toEqual([
      { name: 'tészta', quantity: 2, unit: 'pcs' },
    ]);
    expect(parseItemEntries('1 fej fokhagyma')).toEqual([
      { name: 'fokhagyma', quantity: 1, unit: 'pcs' },
    ]);
    expect(parseItemEntries('3 gerezd fokhagyma')).toEqual([
      { name: 'fokhagyma', quantity: 3, unit: 'pcs' },
    ]);
    expect(parseItemEntries('2 üveg sör')).toEqual([
      { name: 'sör', quantity: 2, unit: 'pcs' },
    ]);
  });

  it('matches long unit words instead of their short-alias prefixes', () => {
    expect(parseItemEntries('3 méter kábel')).toEqual([
      { name: 'kábel', quantity: 3, unit: 'm' },
    ]);
    expect(parseItemEntries('2 gramm só')).toEqual([
      { name: 'só', quantity: 2, unit: 'g' },
    ]);
    expect(parseItemEntries('2 kilogramm liszt')).toEqual([
      { name: 'liszt', quantity: 2, unit: 'kg' },
    ]);
  });

  it('parses a full Hungarian shopping list', () => {
    const input = `45 dkg darált háztartási keksz
3 ek. kakaópor
10 dkg porcukor
3 ek rumaroma
3 dl tej`;
    expect(parseItemEntries(input)).toEqual([
      { name: 'darált háztartási keksz', quantity: 450, unit: 'g' },
      { name: 'kakaópor', quantity: 0.045, unit: 'L' },
      { name: 'porcukor', quantity: 100, unit: 'g' },
      { name: 'rumaroma', quantity: 0.045, unit: 'L' },
      { name: 'tej', quantity: 0.3, unit: 'L' },
    ]);
  });

  it('accepts comma decimal separator ("0,5 l milk")', () => {
    expect(parseItemEntries('0,5 l milk')).toEqual([
      { name: 'milk', quantity: 0.5, unit: 'L' },
    ]);
  });

  it('leaves unknown units in the name', () => {
    expect(parseItemEntries('2 bags flour')).toEqual([
      { name: '2 bags flour', quantity: null, unit: null },
    ]);
  });

  it('extracts bare number as quantity with null unit ("3 apples")', () => {
    expect(parseItemEntries('3 apples')).toEqual([
      { name: 'apples', quantity: 3, unit: null },
    ]);
  });

  it('keeps trailing bare numbers in the name (timestamps, versions)', () => {
    expect(parseItemEntries('Dupe Add 123456789')).toEqual([
      { name: 'Dupe Add 123456789', quantity: null, unit: null },
    ]);
  });

  it('does not extract numbers in the middle of the name', () => {
    expect(parseItemEntries('cheese 2 kinds mix')).toEqual([
      { name: 'cheese 2 kinds mix', quantity: null, unit: null },
    ]);
  });

  it('keeps per-item quantities in a multi-line paste', () => {
    expect(parseItemEntries('milk 2 kg\neggs\n50 dkg butter')).toEqual([
      { name: 'milk', quantity: 2, unit: 'kg' },
      { name: 'eggs', quantity: null, unit: null },
      { name: 'butter', quantity: 500, unit: 'g' },
    ]);
  });

  it('empty name after extraction (input was just "2 kg") keeps quantity for the caller', () => {
    expect(parseItemEntries('2 kg')).toEqual([
      { name: '', quantity: 2, unit: 'kg' },
    ]);
  });

  it('strips bullets before extracting quantity + unit', () => {
    expect(parseItemEntries('- 2 kg flour\n1. 3 apples')).toEqual([
      { name: 'flour', quantity: 2, unit: 'kg' },
      { name: 'apples', quantity: 3, unit: null },
    ]);
  });

  it('parseItemNames strips extracted quantity + unit from names', () => {
    expect(parseItemNames('2 kg flour, 3 apples')).toEqual(['flour', 'apples']);
  });
});

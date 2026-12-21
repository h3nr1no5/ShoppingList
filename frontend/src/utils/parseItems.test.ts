import { describe, it, expect } from 'vitest';
import { parseItemEntries } from './parseItems';

describe('parseItemEntries', () => {
  it('returns entries with null quantity/unit when none present', () => {
    expect(parseItemEntries('Milk')).toEqual([
      { name: 'Milk', quantity: null, unit: null, isChecked: false },
    ]);
  });

  it('splits on newlines (LF and CRLF)', () => {
    expect(parseItemEntries('Apples\nBananas\r\nMilk')).toEqual([
      { name: 'Apples', quantity: null, unit: null, isChecked: false },
      { name: 'Bananas', quantity: null, unit: null, isChecked: false },
      { name: 'Milk', quantity: null, unit: null, isChecked: false },
    ]);
  });

  it('splits on bare CR line endings (regression: full list added as one item)', () => {
    expect(parseItemEntries('45 dkg keksz\r3 ek. kakaópor\r3 dl tej')).toEqual([
      { name: 'keksz', quantity: 450, unit: 'g', isChecked: false },
      { name: 'kakaópor', quantity: 0.045, unit: 'L', isChecked: false },
      { name: 'tej', quantity: 0.3, unit: 'L', isChecked: false },
    ]);
  });

  it('splits on Unicode U+2028 line separators', () => {
    expect(parseItemEntries('Apples Bananas')).toEqual([
      { name: 'Apples', quantity: null, unit: null, isChecked: false },
      { name: 'Bananas', quantity: null, unit: null, isChecked: false },
    ]);
  });

  it('extracts leading quantity + unit ("2 kg flour")', () => {
    expect(parseItemEntries('2 kg flour')).toEqual([
      { name: 'flour', quantity: 2, unit: 'kg', isChecked: false },
    ]);
  });

  it('extracts trailing quantity + unit ("flour 2 kg")', () => {
    expect(parseItemEntries('flour 2 kg')).toEqual([
      { name: 'flour', quantity: 2, unit: 'kg', isChecked: false },
    ]);
  });

  it('handles quantity glued to the unit ("2kg flour", "flour 500g")', () => {
    expect(parseItemEntries('2kg flour')).toEqual([
      { name: 'flour', quantity: 2, unit: 'kg', isChecked: false },
    ]);
    expect(parseItemEntries('flour 500g')).toEqual([
      { name: 'flour', quantity: 500, unit: 'g', isChecked: false },
    ]);
  });

  it('converts dkg to grams (1 dkg = 10 g)', () => {
    expect(parseItemEntries('50 dkg butter')).toEqual([
      { name: 'butter', quantity: 500, unit: 'g', isChecked: false },
    ]);
    expect(parseItemEntries('butter 5 dkg')).toEqual([
      { name: 'butter', quantity: 50, unit: 'g', isChecked: false },
    ]);
  });

  it('converts dl and ml to liters', () => {
    expect(parseItemEntries('3 dl milk')).toEqual([
      { name: 'milk', quantity: 0.3, unit: 'L', isChecked: false },
    ]);
    expect(parseItemEntries('milk 250 ml')).toEqual([
      { name: 'milk', quantity: 0.25, unit: 'L', isChecked: false },
    ]);
  });

  it('converts db to pcs', () => {
    expect(parseItemEntries('5 db alma')).toEqual([
      { name: 'alma', quantity: 5, unit: 'pcs', isChecked: false },
    ]);
  });

  it('converts ek (evőkanál) to liters and cleans trailing punctuation from the name', () => {
    expect(parseItemEntries('3 ek. kakaópor')).toEqual([
      { name: 'kakaópor', quantity: 0.045, unit: 'L', isChecked: false },
    ]);
    expect(parseItemEntries('3 ek rumaroma')).toEqual([
      { name: 'rumaroma', quantity: 0.045, unit: 'L', isChecked: false },
    ]);
  });

  it('converts tk (teáskanál) to liters', () => {
    expect(parseItemEntries('2 tk só')).toEqual([
      { name: 'só', quantity: 0.01, unit: 'L', isChecked: false },
    ]);
  });

  it('maps Hungarian countable units to pcs', () => {
    expect(parseItemEntries('2 csomag tészta')).toEqual([
      { name: 'tészta', quantity: 2, unit: 'pcs', isChecked: false },
    ]);
    expect(parseItemEntries('1 fej fokhagyma')).toEqual([
      { name: 'fokhagyma', quantity: 1, unit: 'pcs', isChecked: false },
    ]);
    expect(parseItemEntries('3 gerezd fokhagyma')).toEqual([
      { name: 'fokhagyma', quantity: 3, unit: 'pcs', isChecked: false },
    ]);
    expect(parseItemEntries('2 üveg sör')).toEqual([
      { name: 'sör', quantity: 2, unit: 'pcs', isChecked: false },
    ]);
  });

  it('matches long unit words instead of their short-alias prefixes', () => {
    expect(parseItemEntries('3 méter kábel')).toEqual([
      { name: 'kábel', quantity: 3, unit: 'm', isChecked: false },
    ]);
    expect(parseItemEntries('2 gramm só')).toEqual([
      { name: 'só', quantity: 2, unit: 'g', isChecked: false },
    ]);
    expect(parseItemEntries('2 kilogramm liszt')).toEqual([
      { name: 'liszt', quantity: 2, unit: 'kg', isChecked: false },
    ]);
  });

  it('parses a full Hungarian shopping list', () => {
    const input = `45 dkg darált háztartási keksz
3 ek. kakaópor
10 dkg porcukor
3 ek rumaroma
3 dl tej`;
    expect(parseItemEntries(input)).toEqual([
      { name: 'darált háztartási keksz', quantity: 450, unit: 'g', isChecked: false },
      { name: 'kakaópor', quantity: 0.045, unit: 'L', isChecked: false },
      { name: 'porcukor', quantity: 100, unit: 'g', isChecked: false },
      { name: 'rumaroma', quantity: 0.045, unit: 'L', isChecked: false },
      { name: 'tej', quantity: 0.3, unit: 'L', isChecked: false },
    ]);
  });

  it('accepts comma decimal separator ("0,5 l milk")', () => {
    expect(parseItemEntries('0,5 l milk')).toEqual([
      { name: 'milk', quantity: 0.5, unit: 'L', isChecked: false },
    ]);
  });

  it('leaves unknown units in the name', () => {
    expect(parseItemEntries('2 bags flour')).toEqual([
      { name: '2 bags flour', quantity: null, unit: null, isChecked: false },
    ]);
  });

  it('extracts bare number as quantity with null unit ("3 apples")', () => {
    expect(parseItemEntries('3 apples')).toEqual([
      { name: 'apples', quantity: 3, unit: null, isChecked: false },
    ]);
  });

  it('keeps trailing bare numbers in the name (timestamps, versions)', () => {
    expect(parseItemEntries('Dupe Add 123456789')).toEqual([
      { name: 'Dupe Add 123456789', quantity: null, unit: null, isChecked: false },
    ]);
  });

  it('does not extract numbers in the middle of the name', () => {
    expect(parseItemEntries('cheese 2 kinds mix')).toEqual([
      { name: 'cheese 2 kinds mix', quantity: null, unit: null, isChecked: false },
    ]);
  });

  it('keeps per-item quantities in a multi-line paste', () => {
    expect(parseItemEntries('milk 2 kg\neggs\n50 dkg butter')).toEqual([
      { name: 'milk', quantity: 2, unit: 'kg', isChecked: false },
      { name: 'eggs', quantity: null, unit: null, isChecked: false },
      { name: 'butter', quantity: 500, unit: 'g', isChecked: false },
    ]);
  });

  it('empty name after extraction (input was just "2 kg") keeps quantity for the caller', () => {
    expect(parseItemEntries('2 kg')).toEqual([
      { name: '', quantity: 2, unit: 'kg', isChecked: false },
    ]);
  });

  it('strips bullets before extracting quantity + unit', () => {
    expect(parseItemEntries('- 2 kg flour\n1. 3 apples')).toEqual([
      { name: 'flour', quantity: 2, unit: 'kg', isChecked: false },
      { name: 'apples', quantity: 3, unit: null, isChecked: false },
    ]);
  });

  it('parses checkbox markers: [x] marks checked, [] stays unchecked', () => {
    expect(parseItemEntries('[x] milk\n[] bread\n[ ] eggs')).toEqual([
      { name: 'milk', quantity: null, unit: null, isChecked: true },
      { name: 'bread', quantity: null, unit: null, isChecked: false },
      { name: 'eggs', quantity: null, unit: null, isChecked: false },
    ]);
  });

  it('accepts [X] and markdown-style "- [x]" markers', () => {
    expect(parseItemEntries('[X] Milk\n- [x] Bread\n1. [x] Eggs')).toEqual([
      { name: 'Milk', quantity: null, unit: null, isChecked: true },
      { name: 'Bread', quantity: null, unit: null, isChecked: true },
      { name: 'Eggs', quantity: null, unit: null, isChecked: true },
    ]);
  });

  it('extracts quantity/unit after a checkbox marker', () => {
    expect(parseItemEntries('[x] 45 dkg keksz')).toEqual([
      { name: 'keksz', quantity: 450, unit: 'g', isChecked: true },
    ]);
  });

  it('dedupes "[x] milk" against plain "milk"', () => {
    expect(parseItemEntries('[x] milk, Milk')).toEqual([
      { name: 'milk', quantity: null, unit: null, isChecked: true },
    ]);
  });

  it('leaves bracket text that is not a checkbox marker in the name', () => {
    expect(parseItemEntries('[special] offer milk')).toEqual([
      { name: '[special] offer milk', quantity: null, unit: null, isChecked: false },
    ]);
  });

  it('strips dangling trailing punctuation left by extraction ("Salt,500g")', () => {
    expect(parseItemEntries('Salt,500g')).toEqual([
      { name: 'Salt', quantity: 500, unit: 'g', isChecked: false },
    ]);
  });
});

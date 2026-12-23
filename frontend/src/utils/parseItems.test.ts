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
      { name: 'kakaópor', quantity: 45, unit: 'ml', isChecked: false },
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

  it('keeps dl in liters and ml as its own unit', () => {
    expect(parseItemEntries('3 dl milk')).toEqual([
      { name: 'milk', quantity: 0.3, unit: 'L', isChecked: false },
    ]);
    expect(parseItemEntries('milk 250 ml')).toEqual([
      { name: 'milk', quantity: 250, unit: 'ml', isChecked: false },
    ]);
  });

  it('converts db to pcs', () => {
    expect(parseItemEntries('5 db alma')).toEqual([
      { name: 'alma', quantity: 5, unit: 'pcs', isChecked: false },
    ]);
  });

  it('converts ek (evőkanál) to milliliters and cleans trailing punctuation from the name', () => {
    expect(parseItemEntries('3 ek. kakaópor')).toEqual([
      { name: 'kakaópor', quantity: 45, unit: 'ml', isChecked: false },
    ]);
    expect(parseItemEntries('3 ek rumaroma')).toEqual([
      { name: 'rumaroma', quantity: 45, unit: 'ml', isChecked: false },
    ]);
  });

  it('converts tk (teáskanál) to milliliters', () => {
    expect(parseItemEntries('2 tk só')).toEqual([
      { name: 'só', quantity: 10, unit: 'ml', isChecked: false },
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

  it('maps Czech and Slovak countable units to pcs', () => {
    expect(parseItemEntries('6 stroužků česneku s olejem')).toEqual([
      { name: 'česneku s olejem', quantity: 6, unit: 'pcs', isChecked: false },
    ]);
    expect(parseItemEntries('6 strúčkov cesnaku')).toEqual([
      { name: 'cesnaku', quantity: 6, unit: 'pcs', isChecked: false },
    ]);
    expect(parseItemEntries('2 kusy chleba')).toEqual([
      { name: 'chleba', quantity: 2, unit: 'pcs', isChecked: false },
    ]);
    expect(parseItemEntries('3 strúčky cesnaku')).toEqual([
      { name: 'cesnaku', quantity: 3, unit: 'pcs', isChecked: false },
    ]);
    expect(parseItemEntries('4 kusů sýra')).toEqual([
      { name: 'sýra', quantity: 4, unit: 'pcs', isChecked: false },
    ]);
    expect(parseItemEntries('2 balenie múky')).toEqual([
      { name: 'múky', quantity: 2, unit: 'pcs', isChecked: false },
    ]);
  });

  it('leaves numbers that are not a recognized unit attached mid-line', () => {
    expect(parseItemEntries('6 neznámych slov tu')).toEqual([
      { name: 'neznámych slov tu', quantity: 6, unit: null, isChecked: false },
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
      { name: 'kakaópor', quantity: 45, unit: 'ml', isChecked: false },
      { name: 'porcukor', quantity: 100, unit: 'g', isChecked: false },
      { name: 'rumaroma', quantity: 45, unit: 'ml', isChecked: false },
      { name: 'tej', quantity: 0.3, unit: 'L', isChecked: false },
    ]);
  });

  it('accepts comma decimal separator ("0,5 l milk")', () => {
    expect(parseItemEntries('0,5 l milk')).toEqual([
      { name: 'milk', quantity: 0.5, unit: 'L', isChecked: false },
    ]);
  });

  it('extracts a leading bare number even with an unrecognized unit word ("2 bags flour")', () => {
    expect(parseItemEntries('2 bags flour')).toEqual([
      { name: 'bags flour', quantity: 2, unit: null, isChecked: false },
    ]);
  });

  it('extracts a leading bare number from a multi-word recipe line ("1 veľká cibuľa")', () => {
    expect(parseItemEntries('1 veľká cibuľa')).toEqual([
      { name: 'veľká cibuľa', quantity: 1, unit: null, isChecked: false },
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

  it('uses the higher value of a quantity range followed by a unit ("750-800 g …")', () => {
    expect(parseItemEntries('750-800 g hovädzieho zadného')).toEqual([
      { name: 'hovädzieho zadného', quantity: 800, unit: 'g', isChecked: false },
    ]);
  });

  it('uses the higher value of a bare leading range ("1-2 chillies")', () => {
    expect(parseItemEntries('1-2 zelené chilli papričky')).toEqual([
      { name: 'zelené chilli papričky', quantity: 2, unit: null, isChecked: false },
    ]);
    expect(parseItemEntries('4-5 trojuholníkov taveného syra')).toEqual([
      { name: 'trojuholníkov taveného syra', quantity: 5, unit: null, isChecked: false },
    ]);
    expect(parseItemEntries('2-3 apples')).toEqual([
      { name: 'apples', quantity: 3, unit: null, isChecked: false },
    ]);
  });

  it('handles comma decimals and en dashes in ranges', () => {
    expect(parseItemEntries('0,5-1 l milk')).toEqual([
      { name: 'milk', quantity: 1, unit: 'L', isChecked: false },
    ]);
    expect(parseItemEntries('2–3 kg flour')).toEqual([
      { name: 'flour', quantity: 3, unit: 'kg', isChecked: false },
    ]);
  });

  it('uses the higher value of a spaced range ("1 - 2 chillies")', () => {
    expect(parseItemEntries('1 - 2 chillies')).toEqual([
      { name: 'chillies', quantity: 2, unit: null, isChecked: false },
    ]);
    expect(parseItemEntries('750 - 800 g hovädzieho zadného')).toEqual([
      { name: 'hovädzieho zadného', quantity: 800, unit: 'g', isChecked: false },
    ]);
  });

  it('uses the highest value of a multi-member range ("2-3-4 kg flour")', () => {
    expect(parseItemEntries('2-3-4 kg flour')).toEqual([
      { name: 'flour', quantity: 4, unit: 'kg', isChecked: false },
    ]);
    expect(parseItemEntries('2 - 3 - 4 kg flour')).toEqual([
      { name: 'flour', quantity: 4, unit: 'kg', isChecked: false },
    ]);
  });

  it('uses the higher value of a reversed range ("10-2 kg")', () => {
    expect(parseItemEntries('10-2 kg')).toEqual([
      { name: '', quantity: 10, unit: 'kg', isChecked: false },
    ]);
  });

  it('does not extract a negative leading number ("-2 kg jablka")', () => {
    expect(parseItemEntries('-2 kg jablka')).toEqual([
      { name: '-2 kg jablka', quantity: null, unit: null, isChecked: false },
    ]);
  });

  it('pins leading-number trade-offs (documented behavior)', () => {
    expect(parseItemEntries('3 in 1 káva')).toEqual([
      { name: 'in 1 káva', quantity: 3, unit: null, isChecked: false },
    ]);
    expect(parseItemEntries('7 days croissant')).toEqual([
      { name: 'days croissant', quantity: 7, unit: null, isChecked: false },
    ]);
    // Range members beyond 9999 are clamped by callers (clampQuantity).
    expect(parseItemEntries('2024-2025 plán')).toEqual([
      { name: 'plán', quantity: 2025, unit: null, isChecked: false },
    ]);
  });

  it('converts pl (polievková lyžica) to milliliters', () => {
    expect(parseItemEntries('3 pl kukurice')).toEqual([
      { name: 'kukurice', quantity: 45, unit: 'ml', isChecked: false },
    ]);
  });

  it('converts čl (čajová lyžička) to milliliters', () => {
    expect(parseItemEntries('3 čl cukru')).toEqual([
      { name: 'cukru', quantity: 15, unit: 'ml', isChecked: false },
    ]);
  });

  it('converts full Slovak spoon words to milliliters', () => {
    expect(parseItemEntries('4 lyžice oleja')).toEqual([
      { name: 'oleja', quantity: 60, unit: 'ml', isChecked: false },
    ]);
    expect(parseItemEntries('10 lyžíc pikantného kečupu')).toEqual([
      { name: 'pikantného kečupu', quantity: 150, unit: 'ml', isChecked: false },
    ]);
    expect(parseItemEntries('4 lyzice oleja')).toEqual([
      { name: 'oleja', quantity: 60, unit: 'ml', isChecked: false },
    ]);
    expect(parseItemEntries('2 lyžičky cukru')).toEqual([
      { name: 'cukru', quantity: 10, unit: 'ml', isChecked: false },
    ]);
  });

  it('does not match "pl" as a unit prefix of real words', () => {
    // "pl" must not match "plot"/"plus"; the 2-token bare-number branch
    // still applies (quantity 2, unit null — never unit 'L').
    expect(parseItemEntries('2 plot')).toEqual([
      { name: 'plot', quantity: 2, unit: null, isChecked: false },
    ]);
    expect(parseItemEntries('2 plus')).toEqual([
      { name: 'plus', quantity: 2, unit: null, isChecked: false },
    ]);
  });

  it('leaves hyphenated names with a trailing number untouched', () => {
    expect(parseItemEntries('coca-cola 2')).toEqual([
      { name: 'coca-cola 2', quantity: null, unit: null, isChecked: false },
    ]);
  });

  describe('stray countable unit words in the name (Hungarian "db"/"fej" paste)', () => {
    it('consumes "db" sitting between the quantity and the name', () => {
      expect(parseItemEntries('1 közepes db paprika')).toEqual([
        { name: 'közepes paprika', quantity: 1, unit: 'pcs', isChecked: false },
      ]);
      expect(parseItemEntries('1 kis db paradicsom')).toEqual([
        { name: 'kis paradicsom', quantity: 1, unit: 'pcs', isChecked: false },
      ]);
    });

    it('consumes "fej" sitting between the quantity and the name', () => {
      expect(parseItemEntries('2 közepes fej vöröshagyma')).toEqual([
        { name: 'közepes vöröshagyma', quantity: 2, unit: 'pcs', isChecked: false },
      ]);
    });

    it('keeps adjacent forms working (regression)', () => {
      expect(parseItemEntries('3 db babérlevél')).toEqual([
        { name: 'babérlevél', quantity: 3, unit: 'pcs', isChecked: false },
      ]);
      expect(parseItemEntries('2 gerezd fokhagyma')).toEqual([
        { name: 'fokhagyma', quantity: 2, unit: 'pcs', isChecked: false },
      ]);
    });

    it('adds szelet as a countable unit ("6 szelet kenyér (a tálaláshoz)")', () => {
      expect(parseItemEntries('6 szelet kenyér (a tálaláshoz)')).toEqual([
        { name: 'kenyér (a tálaláshoz)', quantity: 6, unit: 'pcs', isChecked: false },
      ]);
    });

    it('does not match "szelet" as a prefix of longer words', () => {
      expect(parseItemEntries('2 szeletelt sonka')).toEqual([
        { name: 'szeletelt sonka', quantity: 2, unit: null, isChecked: false },
      ]);
    });

    it('never touches weight/length/liquid aliases mid-name', () => {
      expect(parseItemEntries('80 g gersli')).toEqual([
        { name: 'gersli', quantity: 80, unit: 'g', isChecked: false },
      ]);
      expect(parseItemEntries('1 l víz (amennyi ellepi)')).toEqual([
        { name: 'víz (amennyi ellepi)', quantity: 1, unit: 'L', isChecked: false },
      ]);
    });

    it('leaves quantity-less lines completely untouched ("só ízlés szerint", "paprika db")', () => {
      expect(parseItemEntries('só ízlés szerint')).toEqual([
        { name: 'só ízlés szerint', quantity: null, unit: null, isChecked: false },
      ]);
      // No quantity extracted → no mid-name stripping.
      expect(parseItemEntries('paprika db')).toEqual([
        { name: 'paprika db', quantity: null, unit: null, isChecked: false },
      ]);
    });

    it('never empties the name by stripping ("2 db")', () => {
      // "2 db" is caught earlier by the adjacent number+unit path (same as
      // "2 kg"): the name is intentionally empty and the quantity is kept
      // for the caller. The mid-name consumer itself has its own empty-name
      // guard and only runs when the unit was NOT adjacent.
      expect(parseItemEntries('2 db')).toEqual([
        { name: '', quantity: 2, unit: 'pcs', isChecked: false },
      ]);
    });

    it('consumes stray units after a leading range too ("1-2 közepes db paprika")', () => {
      expect(parseItemEntries('1-2 közepes db paprika')).toEqual([
        { name: 'közepes paprika', quantity: 2, unit: 'pcs', isChecked: false },
      ]);
    });

    it('parses the full Hungarian recipe paste', () => {
      const input = `50 dkg darált hús
3 db tojás
1 közepes db paprika
1 kis db paradicsom
2 közepes fej vöröshagyma
2 gerezd fokhagyma
3 db babérlevél
6 szelet kenyér (a tálaláshoz)
80 g gersli
1 l víz (amennyi ellepi)
2 ek olaj
1 tk só
só ízlés szerint
5 dl tejföl
25 dkg trappista sajt
1 csomag tészta
bors ízlés szerint`;
      expect(parseItemEntries(input)).toEqual([
        { name: 'darált hús', quantity: 500, unit: 'g', isChecked: false },
        { name: 'tojás', quantity: 3, unit: 'pcs', isChecked: false },
        { name: 'közepes paprika', quantity: 1, unit: 'pcs', isChecked: false },
        { name: 'kis paradicsom', quantity: 1, unit: 'pcs', isChecked: false },
        { name: 'közepes vöröshagyma', quantity: 2, unit: 'pcs', isChecked: false },
        { name: 'fokhagyma', quantity: 2, unit: 'pcs', isChecked: false },
        { name: 'babérlevél', quantity: 3, unit: 'pcs', isChecked: false },
        { name: 'kenyér (a tálaláshoz)', quantity: 6, unit: 'pcs', isChecked: false },
        { name: 'gersli', quantity: 80, unit: 'g', isChecked: false },
        { name: 'víz (amennyi ellepi)', quantity: 1, unit: 'L', isChecked: false },
        { name: 'olaj', quantity: 30, unit: 'ml', isChecked: false },
        { name: 'só', quantity: 5, unit: 'ml', isChecked: false },
        { name: 'só ízlés szerint', quantity: null, unit: null, isChecked: false },
        { name: 'tejföl', quantity: 0.5, unit: 'L', isChecked: false },
        { name: 'trappista sajt', quantity: 250, unit: 'g', isChecked: false },
        { name: 'tészta', quantity: 1, unit: 'pcs', isChecked: false },
        { name: 'bors ízlés szerint', quantity: null, unit: null, isChecked: false },
      ]);
    });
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

import { describe, it, expect } from 'vitest';
import { CATEGORIES, CATEGORY_MAP } from '../../data';
import { buildIndex, matchAnswer } from '../matcher';
import { getStreakMultiplier, isDuplicateAnswer, scoreAcceptedAnswer, sumPot } from '../gameLogic';
import { buildShareText, getDailyCategories, getDailyPuzzleNumber } from '../daily';

describe('Dataset integrity (all 8 categories)', () => {
  it('has at least 8 categories with 2000+ total entries', () => {
    expect(CATEGORIES.length).toBeGreaterThanOrEqual(8);
    const total = CATEGORIES.reduce((s, c) => s + c.entries.length, 0);
    expect(total).toBeGreaterThanOrEqual(2000);
  });

  for (const cat of CATEGORIES) {
    it(`${cat.id}: no duplicate canonical names, valid tiers, clean aliases, self-resolves`, () => {
      const seen = new Set<string>();
      for (const e of cat.entries) {
        const key = e.name.toLowerCase();
        expect(seen.has(key), `Duplicate entry ${e.name} in ${cat.id}`).toBe(false);
        seen.add(key);
        expect([1, 2, 3, 4, 5]).toContain(e.tier);
        for (const a of e.aliases || []) {
          expect(a.trim().length).toBeGreaterThan(0);
          expect(a).not.toMatch(/rcmp dog killings|wild dogs act/i);
          expect(a).not.toMatch(/[\u0250-\u02AF]/);
        }
      }

      const idx = buildIndex(cat);
      for (const e of cat.entries) {
        const r = matchAnswer(idx, e.name);
        const ok =
          (r.kind === 'exact' && r.entry.name === e.name) ||
          (r.kind === 'tie' && r.options.some((o) => o.name === e.name));
        expect(ok, `Failed self-match for ${cat.id}: ${e.name} -> ${r.kind}`).toBe(true);
      }
    });
  }
});

describe('Improved typo & anti-collision matcher', () => {
  const countriesIdx = buildIndex(CATEGORY_MAP.countries);
  const dogsIdx = buildIndex(CATEGORY_MAP.dogs);
  const elementsIdx = buildIndex(CATEGORY_MAP.elements);
  const citiesIdx = buildIndex(CATEGORY_MAP.cities);

  it('accepts exact names, aliases, and plurals', () => {
    expect(matchAnswer(countriesIdx, 'USA')).toMatchObject({ kind: 'exact', entry: { name: 'United States' } });
    expect(matchAnswer(countriesIdx, 'burma')).toMatchObject({ kind: 'exact', entry: { name: 'Myanmar' } });
    expect(matchAnswer(elementsIdx, 'Au')).toMatchObject({ kind: 'exact', entry: { name: 'Gold' } });
    expect(matchAnswer(elementsIdx, 'H')).toMatchObject({ kind: 'exact', entry: { name: 'Hydrogen' } });
    expect(matchAnswer(citiesIdx, 'NYC')).toMatchObject({ kind: 'exact', entry: { name: 'New York City' } });
    expect(matchAnswer(dogsIdx, 'poodles')).toMatchObject({ kind: 'exact', entry: { name: 'Poodle' } });
  });

  it('fixes first-letter typos like Kroatia -> Croatia', () => {
    const r = matchAnswer(countriesIdx, 'Kroatia');
    expect(r.kind).toBe('corrected');
    if (r.kind === 'corrected') expect(r.entry.name).toBe('Croatia');

    const r2 = matchAnswer(countriesIdx, 'Phinland');
    expect(r2.kind).toBe('corrected');
    if (r2.kind === 'corrected') expect(r2.entry.name).toBe('Finland');
  });

  it('offers fair typo correction for close misspellings', () => {
    const r = matchAnswer(countriesIdx, 'Argentnia');
    expect(r.kind).toBe('corrected');
    if (r.kind === 'corrected') expect(r.entry.name).toBe('Argentina');

    const r2 = matchAnswer(dogsIdx, 'Golden Retrever');
    expect(r2.kind).toBe('corrected');
    if (r2.kind === 'corrected') expect(r2.entry.name).toBe('Golden Retriever');
  });

  it('blocks city-to-country false positives (Lagos -> Laos, Portland -> Poland, etc.)', () => {
    for (const wrong of ['Lagos', 'Portland', 'Perth', 'Bali', 'Paris', 'London', 'Texas', 'Africa', 'Europe']) {
      const r = matchAnswer(countriesIdx, wrong);
      expect(r.kind, `Expected ${wrong} to bust in countries`).toBe('none');
    }
  });

  it('rejects genuinely wrong answers across categories', () => {
    expect(matchAnswer(dogsIdx, 'Maine Coon').kind).toBe('none');
    expect(matchAnswer(dogsIdx, 'cat').kind).toBe('none');
    expect(matchAnswer(elementsIdx, 'Water').kind).toBe('none');
    expect(matchAnswer(elementsIdx, 'Kryptonite').kind).toBe('none');
    expect(matchAnswer(countriesIdx, 'qwertyuiop').kind).toBe('none');
  });
});

describe('Push-your-luck scoring, duplicates, and daily determinism', () => {
  it('applies escalating streak multipliers and detects duplicates cleanly', () => {
    expect(getStreakMultiplier(1)).toBe(1.0);
    expect(getStreakMultiplier(4)).toBe(1.25);
    expect(getStreakMultiplier(7)).toBe(1.5);
    expect(getStreakMultiplier(10)).toBe(2.0);

    const a1 = scoreAcceptedAnswer({ name: 'Brazil', tier: 1 }, 'Brazil', 0);
    const a2 = scoreAcceptedAnswer({ name: 'Nauru', tier: 5 }, 'Nauru', 3); // 4th answer -> 1.25x
    expect(a1.awardedPoints).toBe(100);
    expect(a2.awardedPoints).toBe(1875);
    expect(sumPot([a1, a2])).toBe(1975);
    expect(isDuplicateAnswer([a1, a2], 'Brazil')).toBe(true);
    expect(isDuplicateAnswer([a1, a2], 'France')).toBe(false);
  });

  it('picks deterministic daily categories and formats spoiler-free share card', () => {
    const d1 = getDailyCategories('2026-12-25');
    const d2 = getDailyCategories('2026-12-25');
    expect(d1.map((c) => c.id)).toEqual(d2.map((c) => c.id));
    expect(new Set(d1.map((c) => c.id)).size).toBe(3);
    expect(getDailyPuzzleNumber('2026-12-25')).toBe(1);

    const text = buildShareText({
      dateKey: '2026-12-25',
      puzzleNumber: 1,
      totalScore: 1600,
      completedAt: new Date().toISOString(),
      rounds: [
        {
          categoryId: 'countries',
          categoryTitle: 'Countries',
          categoryIcon: '🌍',
          status: 'banked',
          bankedPoints: 1600,
          lostPoints: 0,
          timeRemainingSec: 12,
          answers: [
            scoreAcceptedAnswer({ name: 'Brazil', tier: 1 }, 'Brazil', 0),
            scoreAcceptedAnswer({ name: 'Nauru', tier: 5 }, 'Nauru', 1),
          ],
        },
      ],
    });
    expect(text).toContain('GREED #1');
    expect(text).toContain('1,600 pts');
    expect(text).not.toContain('Brazil');
    expect(text).not.toContain('Nauru');
  });
});

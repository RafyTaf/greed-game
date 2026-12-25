import type { AnswerEntry, CategoryDataset } from '../data/types';

export type MatchResult =
  | { kind: 'empty'; typed: string }
  | { kind: 'exact'; entry: AnswerEntry; typed: string; via?: 'plural' }
  | { kind: 'corrected'; entry: AnswerEntry; typed: string; distance?: number; via?: 'partial' }
  | { kind: 'tie'; options: AnswerEntry[]; typed: string }
  | { kind: 'none'; typed: string };

interface IndexedForm {
  form: string;
  compact: string;
  name: string;
  canon: boolean;
}

export interface CategoryIndex {
  categoryId: string;
  byName: Map<string, AnswerEntry>;
  exact: Map<string, Set<string>>;
  forms: IndexedForm[];
  ambiguous: Map<string, string[]>;
  blocked: Set<string>;
}

export function stripAccents(s: string): string {
  return s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
}

export function normalize(s: string): string {
  let t = String(s ?? '');
  t = t.replace(/[\u2018\u2019\u02bc\u00b4`]/g, "'");
  t = stripAccents(t).toLowerCase();
  t = t.replace(/&/g, ' and ');
  t = t.replace(/[.'\u2019]/g, '');
  t = t.replace(/[^a-z0-9]+/g, ' ').trim();
  t = t.replace(/^the\s+/, '');
  t = t.replace(/\bst\b/g, 'saint');
  return t;
}

export function compact(n: string): string {
  return n.replace(/ /g, '');
}

// Optimal string alignment (restricted Damerau-Levenshtein) distance
export function osa(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  const d: number[][] = Array.from({ length: m + 1 }, (_, i) => {
    const row = new Array<number>(n + 1).fill(0);
    row[0] = i;
    return row;
  });
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, d[i - 2][j - 2] + 1);
      }
      d[i][j] = v;
    }
  }
  return d[m][n];
}

export function maxEdits(len: number): number {
  if (len <= 3) return 0;
  if (len <= 7) return 1;
  return 2;
}

const PHONETIC_FIRST_PAIRS = new Set([
  'ck', 'kc', 'fp', 'pf', 'sz', 'zs', 'jg', 'gj', 'iy', 'yi', 'vw', 'wv', 'cs', 'sc', 'qk', 'kq', 'qc', 'cq'
]);

function isPhoneticFirstMatch(a: string, b: string): boolean {
  if (!a || !b) return false;
  if (a[0] === b[0]) return true;
  return PHONETIC_FIRST_PAIRS.has(a[0] + b[0]);
}

export function singularForms(n: string): string[] {
  const out: string[] = [];
  const words = n.split(' ');
  const last = words[words.length - 1];
  const head = words.slice(0, -1).join(' ');
  const push = (w: string) => {
    if (w && w !== last) out.push((head ? head + ' ' : '') + w);
  };
  if (/ies$/.test(last) && last.length > 4) push(last.slice(0, -3) + 'y');
  if (/(ches|shes|sses|xes|zes)$/.test(last) && last.length > 4) push(last.slice(0, -2));
  if (/s$/.test(last) && !/ss$/.test(last) && last.length > 3) push(last.slice(0, -1));
  if (/es$/.test(last) && last.length > 4) push(last.slice(0, -2));
  return Array.from(new Set(out));
}

export function buildIndex(dataset: CategoryDataset): CategoryIndex {
  const byName = new Map<string, AnswerEntry>();
  const exact = new Map<string, Set<string>>();
  const forms: IndexedForm[] = [];

  const add = (form: string, name: string, canon: boolean) => {
    const n = normalize(form);
    if (!n) return;
    if (!dataset.allowSingleCharAlias && n.length < 2) return;
    for (const key of [n, compact(n)]) {
      if (!exact.has(key)) exact.set(key, new Set());
      exact.get(key)!.add(name);
    }
    forms.push({ form: n, compact: compact(n), name, canon });
  };

  for (const e of dataset.entries) {
    byName.set(e.name, e);
    add(e.name, e.name, true);
    for (const a of e.aliases || []) add(a, e.name, false);
  }

  const ambiguous = new Map<string, string[]>();
  for (const a of dataset.ambiguous || []) {
    const n = normalize(a.alias);
    if (!n) continue;
    ambiguous.set(n, a.options.slice());
    ambiguous.set(compact(n), a.options.slice());
  }

  const blocked = new Set<string>();
  for (const term of dataset.blockedTerms || []) {
    const n = normalize(term);
    if (n) {
      blocked.add(n);
      blocked.add(compact(n));
    }
  }

  return { categoryId: dataset.id, byName, exact, forms, ambiguous, blocked };
}

function lookupExact(index: CategoryIndex, n: string): { name?: string; tie?: string[] } | null {
  if (index.ambiguous.has(n)) return { tie: index.ambiguous.get(n)!.slice() };
  const s = index.exact.get(n);
  if (!s) {
    const c = compact(n);
    if (index.ambiguous.has(c)) return { tie: index.ambiguous.get(c)!.slice() };
    const s2 = index.exact.get(c);
    if (!s2) return null;
    return s2.size === 1 ? { name: Array.from(s2)[0] } : { tie: Array.from(s2) };
  }
  return s.size === 1 ? { name: Array.from(s)[0] } : { tie: Array.from(s) };
}

export function matchAnswer(index: CategoryIndex, raw: string): MatchResult {
  const typed = String(raw ?? '').trim();
  const n = normalize(typed);
  if (!n) return { kind: 'empty', typed };

  // 1. Exact / alias match (takes precedence even if blocked list overlaps)
  let hit = lookupExact(index, n);
  if (hit?.name) {
    return { kind: 'exact', entry: index.byName.get(hit.name)!, typed };
  }
  if (hit?.tie) {
    const opts = hit.tie
      .map((name) => index.byName.get(name))
      .filter((e): e is AnswerEntry => Boolean(e))
      .sort((a, b) => a.name.localeCompare(b.name));
    if (opts.length === 1) return { kind: 'exact', entry: opts[0], typed };
    if (opts.length > 1) return { kind: 'tie', options: opts, typed };
  }

  // 2. Simple plurals
  for (const s of singularForms(n)) {
    hit = lookupExact(index, s);
    if (hit?.name) {
      return { kind: 'exact', entry: index.byName.get(hit.name)!, typed, via: 'plural' };
    }
    if (hit?.tie) {
      const opts = hit.tie
        .map((name) => index.byName.get(name))
        .filter((e): e is AnswerEntry => Boolean(e))
        .sort((a, b) => a.name.localeCompare(b.name));
      if (opts.length === 1) return { kind: 'exact', entry: opts[0], typed, via: 'plural' };
      if (opts.length > 1) return { kind: 'tie', options: opts, typed };
    }
  }

  // Reject known non-member confusables (e.g., Lagos, Portland, Paris in Countries) before fuzzy matching
  const c = compact(n);
  if (index.blocked.has(n) || index.blocked.has(c)) {
    return { kind: 'none', typed };
  }

  // 3. Fair edit distance (using min length to avoid Portland -> Poland false positives,
  //    and allowing first-letter typos like Kroatia -> Croatia when dist === 1 or phonetically close)
  const best = new Map<string, number>();
  if (c.length >= 4) {
    for (const f of index.forms) {
      if (f.compact.length <= 3) continue;
      const minLen = Math.min(c.length, f.compact.length);
      const limit = maxEdits(minLen);
      if (limit <= 0) continue;
      if (Math.abs(f.compact.length - c.length) > limit) continue;

      const sameFirst = f.compact[0] === c[0];
      const phoneticFirst = isPhoneticFirstMatch(c, f.compact);

      // If first letter differs, require >= 5 chars and either phonetic match or exact 1-edit substitution
      if (!sameFirst && c.length < 5) continue;

      let dist = Math.min(osa(c, f.compact), osa(n, f.form));
      if (c.startsWith('ph') && f.compact.startsWith('f')) {
        dist = Math.min(dist, osa('f' + c.slice(2), f.compact) + 1);
      } else if (c.startsWith('f') && f.compact.startsWith('ph')) {
        dist = Math.min(dist, osa('ph' + c.slice(1), f.compact) + 1);
      }
      if (dist > limit) continue;
      if (!sameFirst && !phoneticFirst && dist > 1) continue;
      // Avoid 1-char insertion/deletion on 4-letter target when first letter differs
      if (!sameFirst && minLen <= 4) continue;

      const prev = best.get(f.name);
      if (prev === undefined || dist < prev) best.set(f.name, dist);
    }
  }

  if (best.size > 0) {
    let min = Infinity;
    for (const v of best.values()) min = Math.min(min, v);
    const names = Array.from(best.keys())
      .filter((k) => best.get(k) === min)
      .sort();
    const entries = names.map((name) => index.byName.get(name)!).filter(Boolean);
    if (entries.length === 1) {
      return { kind: 'corrected', entry: entries[0], typed, distance: min };
    }
    if (entries.length > 1) {
      return { kind: 'tie', options: entries.slice(0, 4), typed };
    }
  }

  // 4. Partial prefix match on canonical names (5+ chars, >= 45% coverage)
  if (c.length >= 5) {
    const hits = new Set<string>();
    for (const f of index.forms) {
      if (!f.canon) continue;
      if (f.compact.length > c.length && f.compact.startsWith(c)) {
        hits.add(f.name);
      }
    }
    const names = Array.from(hits).sort();
    if (names.length === 1) {
      const cn = compact(normalize(names[0]));
      if (c.length < 0.45 * cn.length) return { kind: 'none', typed };
      return { kind: 'corrected', entry: index.byName.get(names[0])!, typed, via: 'partial' };
    }
    if (names.length > 1 && names.length <= 4) {
      return {
        kind: 'tie',
        options: names.map((name) => index.byName.get(name)!).filter(Boolean),
        typed,
      };
    }
  }

  return { kind: 'none', typed };
}

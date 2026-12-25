import { TIER_META, type AnswerEntry, type RarityTier } from '../data/types';

export interface AcceptedAnswer {
  entry: AnswerEntry;
  typed: string;
  basePoints: number;
  multiplier: number;
  awardedPoints: number;
  timestampMs: number;
}

export interface RoundOutcome {
  categoryId: string;
  categoryTitle: string;
  categoryIcon: string;
  status: 'banked' | 'busted' | 'timeout';
  bankedPoints: number;
  lostPoints: number;
  answers: AcceptedAnswer[];
  bustedOn?: string;
  timeRemainingSec: number;
}

export const ROUND_DURATION_SEC = 45;
export const DAILY_ROUNDS_COUNT = 3;

export function getStreakMultiplier(streakCount: number): number {
  if (streakCount >= 10) return 2.0;
  if (streakCount >= 7) return 1.5;
  if (streakCount >= 4) return 1.25;
  return 1.0;
}

export function getNextMultiplierThreshold(streakCount: number): { nextAt: number; nextMult: number } | null {
  if (streakCount < 4) return { nextAt: 4, nextMult: 1.25 };
  if (streakCount < 7) return { nextAt: 7, nextMult: 1.5 };
  if (streakCount < 10) return { nextAt: 10, nextMult: 2.0 };
  return null;
}

export function scoreAcceptedAnswer(entry: AnswerEntry, typed: string, currentCount: number, nowMs = Date.now()): AcceptedAnswer {
  const newStreak = currentCount + 1;
  const basePoints = TIER_META[entry.tier].points;
  const multiplier = getStreakMultiplier(newStreak);
  const awardedPoints = Math.round(basePoints * multiplier);
  return {
    entry,
    typed,
    basePoints,
    multiplier,
    awardedPoints,
    timestampMs: nowMs,
  };
}

export function sumPot(answers: AcceptedAnswer[]): number {
  return answers.reduce((acc, a) => acc + a.awardedPoints, 0);
}

export function isDuplicateAnswer(answers: AcceptedAnswer[], canonicalName: string): boolean {
  return answers.some((a) => a.entry.name === canonicalName);
}

export function pickRareGems(entries: AnswerEntry[], usedNames: Set<string>, count = 6): AnswerEntry[] {
  const rare = entries.filter((e) => e.tier >= 4 && !usedNames.has(e.name));
  const pool = rare.length >= count ? rare : entries.filter((e) => e.tier >= 3 && !usedNames.has(e.name));
  // Deterministic-ish shuffle seeded by length & used count
  const copy = pool.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, count).sort((a, b) => b.tier - a.tier);
}

export function getHighestTier(answers: AcceptedAnswer[]): RarityTier | null {
  if (!answers.length) return null;
  let max: RarityTier = 1;
  for (const a of answers) {
    if (a.entry.tier > max) max = a.entry.tier;
  }
  return max;
}

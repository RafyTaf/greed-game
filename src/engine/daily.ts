import { CATEGORIES, TIER_META, type CategoryDataset } from '../data';
import { DAILY_ROUNDS_COUNT, type RoundOutcome } from './gameLogic';

const LAUNCH_DATE_STR = '2026-12-25';
const STATS_KEY = 'greed_stats_v1';
const DAILY_RESULT_PREFIX = 'greed_daily_v1_';

export interface PlayerStats {
  dailyPlayed: number;
  currentStreak: number;
  bestStreak: number;
  lastDailyDate: string | null;
  bestDailyScore: number;
  bestSinglePot: number;
  totalBankedAllTime: number;
  practiceBestByCat: Record<string, number>;
}

export interface StoredDailyRun {
  dateKey: string;
  puzzleNumber: number;
  totalScore: number;
  rounds: RoundOutcome[];
  completedAt: string;
}

export function getEasternDateKey(date = new Date()): string {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return fmt.format(date); // YYYY-MM-DD
}

export function getDailyPuzzleNumber(dateKey: string): number {
  const [y1, m1, d1] = LAUNCH_DATE_STR.split('-').map(Number);
  const [y2, m2, d2] = dateKey.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  const diffDays = Math.floor((t2 - t1) / 86_400_000);
  return Math.max(1, diffDays + 1);
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function getDailyCategories(dateKey: string): CategoryDataset[] {
  const pool = CATEGORIES.slice();
  let seed = hashSeed('greed-daily-' + dateKey);
  for (let i = pool.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, DAILY_ROUNDS_COUNT);
}

export function formatReadableDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(dt);
}

export function loadStats(): PlayerStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (raw) return JSON.parse(raw) as PlayerStats;
  } catch {
    // ignore
  }
  return {
    dailyPlayed: 0,
    currentStreak: 0,
    bestStreak: 0,
    lastDailyDate: null,
    bestDailyScore: 0,
    bestSinglePot: 0,
    totalBankedAllTime: 0,
    practiceBestByCat: {},
  };
}

export function saveStats(stats: PlayerStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }
}

export function loadDailyRun(dateKey: string): StoredDailyRun | null {
  try {
    const raw = localStorage.getItem(DAILY_RESULT_PREFIX + dateKey);
    if (raw) return JSON.parse(raw) as StoredDailyRun;
  } catch {
    // ignore
  }
  return null;
}

export function recordDailyRun(dateKey: string, rounds: RoundOutcome[]): { run: StoredDailyRun; stats: PlayerStats } {
  const puzzleNumber = getDailyPuzzleNumber(dateKey);
  const totalScore = rounds.reduce((s, r) => s + r.bankedPoints, 0);
  const run: StoredDailyRun = {
    dateKey,
    puzzleNumber,
    totalScore,
    rounds,
    completedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(DAILY_RESULT_PREFIX + dateKey, JSON.stringify(run));
  } catch {
    // ignore
  }

  const stats = loadStats();
  if (stats.lastDailyDate !== dateKey) {
    const prevDate = stats.lastDailyDate;
    let isConsecutive = false;
    if (prevDate) {
      const [y1, m1, d1] = prevDate.split('-').map(Number);
      const [y2, m2, d2] = dateKey.split('-').map(Number);
      const diff = Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
      isConsecutive = diff === 1;
    }
    stats.dailyPlayed += 1;
    stats.currentStreak = isConsecutive ? stats.currentStreak + 1 : 1;
    stats.bestStreak = Math.max(stats.bestStreak, stats.currentStreak);
    stats.lastDailyDate = dateKey;
    stats.bestDailyScore = Math.max(stats.bestDailyScore, totalScore);
    for (const r of rounds) {
      stats.bestSinglePot = Math.max(stats.bestSinglePot, r.bankedPoints);
    }
    stats.totalBankedAllTime += totalScore;
    saveStats(stats);
  }

  return { run, stats };
}

export function recordPracticeRound(outcome: RoundOutcome): PlayerStats {
  const stats = loadStats();
  const prev = stats.practiceBestByCat[outcome.categoryId] || 0;
  if (outcome.bankedPoints > prev) {
    stats.practiceBestByCat[outcome.categoryId] = outcome.bankedPoints;
  }
  stats.bestSinglePot = Math.max(stats.bestSinglePot, outcome.bankedPoints);
  stats.totalBankedAllTime += outcome.bankedPoints;
  saveStats(stats);
  return stats;
}

export function buildShareText(run: StoredDailyRun): string {
  const lines: string[] = [];
  lines.push(`GREED #${run.puzzleNumber} · ${formatReadableDate(run.dateKey)}`);
  lines.push(`💰 ${run.totalScore.toLocaleString()} pts`);
  lines.push('');

  run.rounds.forEach((r, idx) => {
    const pills = r.answers.map((a) => TIER_META[a.entry.tier].emoji).join('');
    if (r.status === 'busted') {
      lines.push(`R${idx + 1} ${r.categoryIcon} ${pills}💥 BUSTED (0)`);
    } else if (r.status === 'timeout') {
      lines.push(`R${idx + 1} ${r.categoryIcon} ${pills || '—'}⏱️ ${r.bankedPoints.toLocaleString()}`);
    } else {
      lines.push(`R${idx + 1} ${r.categoryIcon} ${pills || '—'}🏦 ${r.bankedPoints.toLocaleString()}`);
    }
  });

  lines.push('');
  lines.push('https://rafytaf.github.io/greed-game/');
  return lines.join('\n');
}

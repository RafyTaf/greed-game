import { useMemo, useState } from 'react';
import { CATEGORIES, CATEGORY_MAP, TIER_META, type CategoryDataset, type RarityTier } from './data';
import {
  formatReadableDate,
  getDailyCategories,
  getDailyPuzzleNumber,
  getEasternDateKey,
  loadDailyRun,
  loadStats,
  recordDailyRun,
  recordPracticeRound,
  type PlayerStats,
  type StoredDailyRun,
} from './engine/daily';
import type { RoundOutcome } from './engine/gameLogic';
import { sound } from './engine/sound';
import { PlayRound } from './components/PlayRound';
import { RoundSummary } from './components/RoundSummary';
import { DailySummary } from './components/DailySummary';

type Screen =
  | { kind: 'home' }
  | { kind: 'daily-play'; roundIndex: number; completedRounds: RoundOutcome[] }
  | { kind: 'daily-round-summary'; roundIndex: number; completedRounds: RoundOutcome[] }
  | { kind: 'daily-summary'; run: StoredDailyRun }
  | { kind: 'practice-play'; category: CategoryDataset; runKey: number }
  | { kind: 'practice-summary'; category: CategoryDataset; outcome: RoundOutcome };

export default function App() {
  const dateKey = useMemo(() => getEasternDateKey(), []);
  const puzzleNumber = useMemo(() => getDailyPuzzleNumber(dateKey), [dateKey]);
  const dailyCategories = useMemo(() => getDailyCategories(dateKey), [dateKey]);

  const [stats, setStats] = useState<PlayerStats>(() => loadStats());
  const [todayRun, setTodayRun] = useState<StoredDailyRun | null>(() => loadDailyRun(dateKey));
  const [muted, setMuted] = useState<boolean>(() => sound.isMuted());
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });

  const totalEntries = useMemo(
    () => CATEGORIES.reduce((s, c) => s + c.entries.length, 0),
    []
  );

  const handleToggleMute = () => {
    setMuted(sound.toggleMute());
  };

  const startDaily = () => {
    if (todayRun) {
      setScreen({ kind: 'daily-summary', run: todayRun });
      return;
    }
    setScreen({ kind: 'daily-play', roundIndex: 0, completedRounds: [] });
  };

  const startPractice = (cat: CategoryDataset) => {
    setScreen({ kind: 'practice-play', category: cat, runKey: Date.now() });
  };

  const handleDailyRoundComplete = (outcome: RoundOutcome) => {
    if (screen.kind !== 'daily-play') return;
    const completedRounds = [...screen.completedRounds, outcome];
    setScreen({
      kind: 'daily-round-summary',
      roundIndex: screen.roundIndex,
      completedRounds,
    });
  };

  const handleDailyNext = () => {
    if (screen.kind !== 'daily-round-summary') return;
    const nextIdx = screen.roundIndex + 1;
    if (nextIdx < dailyCategories.length) {
      setScreen({
        kind: 'daily-play',
        roundIndex: nextIdx,
        completedRounds: screen.completedRounds,
      });
    } else {
      const { run, stats: updated } = recordDailyRun(dateKey, screen.completedRounds);
      setTodayRun(run);
      setStats(updated);
      setScreen({ kind: 'daily-summary', run });
    }
  };

  const handlePracticeComplete = (outcome: RoundOutcome) => {
    if (screen.kind !== 'practice-play') return;
    const updated = recordPracticeRound(outcome);
    setStats(updated);
    setScreen({ kind: 'practice-summary', category: screen.category, outcome });
  };

  const tiers: RarityTier[] = [1, 2, 3, 4, 5];

  return (
    <div className="app-shell">
      <header className="top-header">
        <button className="brand-btn" onClick={() => setScreen({ kind: 'home' })} aria-label="Greed home">
          <div className="brand-mark">G</div>
          <span className="brand-title">GREED</span>
        </button>

        <div className="header-actions">
          {screen.kind !== 'home' && (
            <button className="icon-btn" onClick={() => setScreen({ kind: 'home' })}>
              Menu
            </button>
          )}
          <button
            className="icon-btn"
            onClick={handleToggleMute}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            title={muted ? 'Unmute sound' : 'Mute sound'}
          >
            {muted ? '🔇 Muted' : '🔊 Sound'}
          </button>
        </div>
      </header>

      {screen.kind === 'home' && (
        <>
          <section className="card hero-card">
            <div className="eyebrow">
              DAILY #{puzzleNumber} · {formatReadableDate(dateKey)}
            </div>
            <h1 className="hero-heading">Stack rare answers. Don&apos;t get greedy.</h1>
            <p className="hero-sub">
              Every valid answer grows your unbanked pot. Rarer deep cuts pay way more. Cash out anytime — one wrong guess wipes the whole round.
            </p>
            <div className="daily-pills">
              {dailyCategories.map((c, idx) => (
                <span key={c.id} className="pill">
                  <span>R{idx + 1}</span>
                  <span>{c.icon}</span>
                  <span>{c.shortPrompt}</span>
                </span>
              ))}
            </div>
            <button className="btn-primary" onClick={startDaily}>
              {todayRun
                ? `VIEW TODAY'S DAILY (${todayRun.totalScore.toLocaleString()} PTS)`
                : `PLAY DAILY #${puzzleNumber}`}
            </button>
          </section>

          <section className="stats-strip" aria-label="Your stats">
            <div className="stat-box">
              <div className="stat-val">{stats.currentStreak}</div>
              <div className="stat-lbl">Daily Streak</div>
            </div>
            <div className="stat-box">
              <div className="stat-val">{stats.bestSinglePot.toLocaleString()}</div>
              <div className="stat-lbl">Best Pot</div>
            </div>
            <div className="stat-box">
              <div className="stat-val">{totalEntries.toLocaleString()}</div>
              <div className="stat-lbl">Verified Answers</div>
            </div>
          </section>

          <section className="card">
            <div className="section-head">
              <h2 className="section-title">Rarity Tiers</h2>
              <span className="section-sub">Plus up to 2.0x streak multiplier</span>
            </div>
            <div className="tier-legend">
              {tiers.map((t) => {
                const m = TIER_META[t];
                return (
                  <div key={t} className="tier-chip" style={{ borderColor: m.colorVar }}>
                    <span style={{ fontSize: 13 }}>{m.emoji}</span>
                    <span className="tier-chip-name" style={{ color: m.colorVar }}>
                      {m.label}
                    </span>
                    <span className="tier-chip-pts">+{m.points}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="card">
            <div className="section-head">
              <h2 className="section-title">Unlimited Practice</h2>
              <span className="section-sub">{CATEGORIES.length} Categories</span>
            </div>
            <div className="category-grid">
              {CATEGORIES.map((cat) => {
                const best = stats.practiceBestByCat[cat.id];
                return (
                  <button key={cat.id} className="cat-card" onClick={() => startPractice(cat)}>
                    <div className="cat-top">
                      <span className="cat-icon">{cat.icon}</span>
                      <span className="cat-count">{cat.entries.length}</span>
                    </div>
                    <div className="cat-name">{cat.shortPrompt}</div>
                    <div className="cat-best">{best ? `Best ${best.toLocaleString()}` : 'Play now →'}</div>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}

      {screen.kind === 'daily-play' && (
        <PlayRound
          key={`daily-${screen.roundIndex}`}
          category={dailyCategories[screen.roundIndex]}
          roundLabel={`DAILY #${puzzleNumber} · ROUND ${screen.roundIndex + 1} OF ${dailyCategories.length}`}
          onComplete={handleDailyRoundComplete}
        />
      )}

      {screen.kind === 'daily-round-summary' && (
        <RoundSummary
          category={CATEGORY_MAP[screen.completedRounds[screen.roundIndex].categoryId]}
          outcome={screen.completedRounds[screen.roundIndex]}
          nextLabel={
            screen.roundIndex + 1 < dailyCategories.length
              ? `NEXT: ROUND ${screen.roundIndex + 2} →`
              : 'SEE DAILY RESULTS 🏆'
          }
          onNext={handleDailyNext}
        />
      )}

      {screen.kind === 'daily-summary' && (
        <DailySummary run={screen.run} stats={stats} onHome={() => setScreen({ kind: 'home' })} />
      )}

      {screen.kind === 'practice-play' && (
        <PlayRound
          key={`practice-${screen.category.id}-${screen.runKey}`}
          category={screen.category}
          roundLabel="PRACTICE MODE"
          onComplete={handlePracticeComplete}
        />
      )}

      {screen.kind === 'practice-summary' && (
        <RoundSummary
          category={screen.category}
          outcome={screen.outcome}
          nextLabel={`PLAY ${screen.category.shortPrompt.toUpperCase()} AGAIN`}
          onNext={() => startPractice(screen.category)}
          onHome={() => setScreen({ kind: 'home' })}
        />
      )}
    </div>
  );
}

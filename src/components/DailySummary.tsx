import { useState } from 'react';
import { TIER_META } from '../data/types';
import { buildShareText, formatReadableDate, type PlayerStats, type StoredDailyRun } from '../engine/daily';

interface DailySummaryProps {
  run: StoredDailyRun;
  stats: PlayerStats;
  onHome: () => void;
}

export function DailySummary({ run, stats, onHome }: DailySummaryProps) {
  const [copied, setCopied] = useState(false);
  const shareText = buildShareText(run);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback
      const ta = document.createElement('textarea');
      ta.value = shareText;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="outcome-hero banked">
        <span className="outcome-badge banked">
          DAILY #{run.puzzleNumber} · {formatReadableDate(run.dateKey)}
        </span>
        <div className="outcome-score" style={{ color: 'var(--gold)' }}>
          {run.totalScore.toLocaleString()}
        </div>
        <p className="hero-sub">Total Daily Points Banked</p>
      </div>

      <div className="stats-strip">
        <div className="stat-box">
          <div className="stat-val">{stats.currentStreak}</div>
          <div className="stat-lbl">Streak</div>
        </div>
        <div className="stat-box">
          <div className="stat-val">{stats.bestDailyScore.toLocaleString()}</div>
          <div className="stat-lbl">Best Daily</div>
        </div>
        <div className="stat-box">
          <div className="stat-val">{stats.dailyPlayed}</div>
          <div className="stat-lbl">Played</div>
        </div>
      </div>

      <div className="card">
        <div className="section-head">
          <h3 className="section-title">Round Breakdown</h3>
          <span className="section-sub">3 Rounds</span>
        </div>
        <div className="breakdown-list">
          {run.rounds.map((r, i) => (
            <div key={r.categoryId} className="breakdown-row">
              <div>
                <div style={{ fontWeight: 800 }}>
                  R{i + 1} · {r.categoryIcon} {r.categoryTitle}
                </div>
                <div style={{ fontSize: 13, marginTop: 2 }}>
                  {r.answers.map((a) => TIER_META[a.entry.tier].emoji).join('') || '—'}
                  {r.status === 'busted' ? '💥' : ''}
                </div>
              </div>
              <div
                className="chip-pts"
                style={{
                  fontSize: 15,
                  color: r.status === 'busted' ? 'var(--danger)' : 'var(--emerald)',
                }}
              >
                {r.status === 'busted' ? 'BUSTED (0)' : `+${r.bankedPoints.toLocaleString()}`}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="section-head" style={{ marginBottom: 0 }}>
          <h3 className="section-title">Spoiler-Free Share Card</h3>
        </div>
        <div className="share-preview">{shareText}</div>
        <button className="btn-primary" onClick={handleCopy}>
          {copied ? '✅ COPIED TO CLIPBOARD!' : '📋 COPY SHARE RESULT'}
        </button>
      </div>

      <button className="btn-secondary" onClick={onHome}>
        Play Unlimited Practice Mode
      </button>
    </div>
  );
}

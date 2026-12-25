import { useMemo } from 'react';
import { TIER_META, type CategoryDataset } from '../data/types';
import { pickRareGems, type RoundOutcome } from '../engine/gameLogic';

interface RoundSummaryProps {
  category: CategoryDataset;
  outcome: RoundOutcome;
  nextLabel: string;
  onNext: () => void;
  onHome?: () => void;
}

export function RoundSummary({ category, outcome, nextLabel, onNext, onHome }: RoundSummaryProps) {
  const isBusted = outcome.status === 'busted';
  const usedNames = useMemo(() => new Set(outcome.answers.map((a) => a.entry.name)), [outcome.answers]);
  const gems = useMemo(() => pickRareGems(category.entries, usedNames, 6), [category.entries, usedNames]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className={`outcome-hero ${isBusted ? 'busted' : 'banked'}`}>
        <span className={`outcome-badge ${isBusted ? 'busted' : 'banked'}`}>
          {isBusted ? '💥 BUSTED — TOO GREEDY' : outcome.status === 'timeout' ? '⏱️ TIME UP — BANKED' : '🏦 CASHED OUT'}
        </span>
        <div className="outcome-score" style={{ color: isBusted ? 'var(--danger)' : 'var(--emerald)' }}>
          {isBusted ? '0' : `+${outcome.bankedPoints.toLocaleString()}`}
        </div>
        <p className="hero-sub">
          {isBusted
            ? `"${outcome.bustedOn}" wasn't on the list — wiped ${outcome.lostPoints.toLocaleString()} unbanked pts.`
            : `Banked ${outcome.answers.length} valid ${outcome.answers.length === 1 ? 'answer' : 'answers'} with ${outcome.timeRemainingSec}s left.`}
        </p>
      </div>

      <div className="card">
        <div className="section-head">
          <h3 className="section-title">Your Answers ({outcome.answers.length})</h3>
          <span className="section-sub">{category.icon} {category.shortPrompt}</span>
        </div>
        {outcome.answers.length === 0 ? (
          <p className="hero-sub">No answers banked this round.</p>
        ) : (
          <div className="breakdown-list">
            {outcome.answers.map((a) => {
              const meta = TIER_META[a.entry.tier];
              return (
                <div key={a.entry.name} className="breakdown-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="tier-dot" style={{ backgroundColor: meta.colorVar }} />
                    <strong>{a.entry.name}</strong>
                    {a.multiplier > 1 && (
                      <span style={{ fontSize: 11, color: 'var(--gold)', fontFamily: 'var(--font-mono)' }}>
                        {a.multiplier}x
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      className="tier-tag"
                      style={{ color: meta.colorVar, backgroundColor: 'rgba(255,255,255,0.06)' }}
                    >
                      {meta.label}
                    </span>
                    <span className="chip-pts" style={{ color: isBusted ? 'var(--text-dim)' : meta.colorVar }}>
                      {isBusted ? `(${a.awardedPoints})` : `+${a.awardedPoints}`}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="card">
        <div className="section-head">
          <h3 className="section-title">Rare & Legendary Gems</h3>
          <span className="section-sub">Deep cuts from this database</span>
        </div>
        <div className="gems-grid">
          {gems.map((g) => {
            const meta = TIER_META[g.tier];
            return (
              <span key={g.name} className="gem-pill" style={{ borderColor: meta.colorVar }}>
                <span>{meta.emoji}</span>
                <span>{g.name}</span>
                <span style={{ color: meta.colorVar, fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                  +{meta.points}
                </span>
              </span>
            );
          })}
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button className="btn-primary" onClick={onNext}>
          {nextLabel}
        </button>
        {onHome && (
          <button className="btn-secondary" onClick={onHome}>
            Back to Menu
          </button>
        )}
      </div>
    </div>
  );
}

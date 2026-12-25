import { useEffect, useMemo, useRef, useState } from 'react';
import { TIER_META, type AnswerEntry, type CategoryDataset } from '../data/types';
import { buildIndex, matchAnswer } from '../engine/matcher';
import {
  ROUND_DURATION_SEC,
  getNextMultiplierThreshold,
  getStreakMultiplier,
  isDuplicateAnswer,
  scoreAcceptedAnswer,
  sumPot,
  type AcceptedAnswer,
  type RoundOutcome,
} from '../engine/gameLogic';
import { sound } from '../engine/sound';

interface PlayRoundProps {
  category: CategoryDataset;
  roundLabel: string;
  onComplete: (outcome: RoundOutcome) => void;
}

type PendingFeedback =
  | { kind: 'typo'; typed: string; entry: AnswerEntry }
  | { kind: 'tie'; typed: string; options: AnswerEntry[] }
  | { kind: 'dup'; text: string }
  | { kind: 'bust'; typed: string; lost: number }
  | null;

export function PlayRound({ category, roundLabel, onComplete }: PlayRoundProps) {
  const index = useMemo(() => buildIndex(category), [category]);

  const [started, setStarted] = useState(false);
  const [timeLeftMs, setTimeLeftMs] = useState(ROUND_DURATION_SEC * 1000);
  const [input, setInput] = useState('');
  const [answers, setAnswers] = useState<AcceptedAnswer[]>([]);
  const [feedback, setFeedback] = useState<PendingFeedback>(null);
  const [bumpKey, setBumpKey] = useState(0);
  const [burst, setBurst] = useState<{ id: number; text: string; color: string } | null>(null);
  const [busting, setBusting] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const answersRef = useRef<AcceptedAnswer[]>([]);
  answersRef.current = answers;
  const finishedRef = useRef(false);
  const lastSecondRef = useRef(ROUND_DURATION_SEC);

  const pot = sumPot(answers);
  const multiplier = getStreakMultiplier(answers.length);
  const nextMult = getNextMultiplierThreshold(answers.length);

  // Start round handler
  const handleStart = () => {
    sound.playStart();
    setStarted(true);
    setTimeout(() => inputRef.current?.focus(), 20);
  };

  // Countdown timer
  useEffect(() => {
    if (!started || busting) return;
    const endAt = Date.now() + timeLeftMs;
    const id = window.setInterval(() => {
      if (finishedRef.current) return;
      const rem = Math.max(0, endAt - Date.now());
      setTimeLeftMs(rem);
      const sec = Math.ceil(rem / 1000);
      if (sec !== lastSecondRef.current) {
        lastSecondRef.current = sec;
        if (sec > 0 && sec <= 10) {
          sound.playTick(sec <= 5);
        }
      }
      if (rem <= 0) {
        finishedRef.current = true;
        window.clearInterval(id);
        const finalPot = sumPot(answersRef.current);
        if (finalPot > 0) sound.playCashOut();
        onComplete({
          categoryId: category.id,
          categoryTitle: category.title,
          categoryIcon: category.icon,
          status: 'timeout',
          bankedPoints: finalPot,
          lostPoints: 0,
          answers: answersRef.current,
          timeRemainingSec: 0,
        });
      }
    }, 80);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [started, busting]);

  const acceptEntry = (entry: AnswerEntry, typed: string) => {
    if (finishedRef.current || busting) return;
    if (isDuplicateAnswer(answersRef.current, entry.name)) {
      sound.playDuplicate();
      setFeedback({ kind: 'dup', text: `"${entry.name}" is already in your pot — keep going!` });
      setInput('');
      inputRef.current?.focus();
      return;
    }

    const scored = scoreAcceptedAnswer(entry, typed, answersRef.current.length);
    const nextAnswers = [scored, ...answersRef.current];
    answersRef.current = nextAnswers;
    setAnswers(nextAnswers);
    setFeedback(null);
    setInput('');
    setBumpKey((k) => k + 1);

    const meta = TIER_META[entry.tier];
    setBurst({
      id: Date.now(),
      text: `+${scored.awardedPoints.toLocaleString()} ${meta.label.toUpperCase()}!`,
      color: meta.colorVar,
    });
    sound.playAccept(entry.tier, nextAnswers.length);
    inputRef.current?.focus();
  };

  const triggerBust = (typed: string) => {
    if (finishedRef.current || busting) return;
    finishedRef.current = true;
    const lost = sumPot(answersRef.current);
    setBusting(true);
    setFeedback({ kind: 'bust', typed, lost });
    sound.playBust();

    window.setTimeout(() => {
      onComplete({
        categoryId: category.id,
        categoryTitle: category.title,
        categoryIcon: category.icon,
        status: 'busted',
        bankedPoints: 0,
        lostPoints: lost,
        answers: answersRef.current,
        bustedOn: typed,
        timeRemainingSec: Math.ceil(timeLeftMs / 1000),
      });
    }, 1050);
  };

  const handleCashOut = () => {
    if (finishedRef.current || busting || pot <= 0) return;
    finishedRef.current = true;
    sound.playCashOut();
    onComplete({
      categoryId: category.id,
      categoryTitle: category.title,
      categoryIcon: category.icon,
      status: 'banked',
      bankedPoints: pot,
      lostPoints: 0,
      answers: answersRef.current,
      timeRemainingSec: Math.ceil(timeLeftMs / 1000),
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!started || busting || finishedRef.current) return;

    // Pressing Enter while a single typo suggestion is open confirms it immediately!
    if (feedback?.kind === 'typo' && input.trim() === '') {
      acceptEntry(feedback.entry, feedback.typed);
      return;
    }

    const trimmed = input.trim();
    if (!trimmed) {
      if (feedback?.kind === 'typo') {
        acceptEntry(feedback.entry, feedback.typed);
      }
      return;
    }

    const res = matchAnswer(index, trimmed);
    if (res.kind === 'empty') return;

    if (res.kind === 'exact') {
      acceptEntry(res.entry, res.typed);
      return;
    }

    if (res.kind === 'corrected') {
      if (isDuplicateAnswer(answersRef.current, res.entry.name)) {
        sound.playDuplicate();
        setFeedback({ kind: 'dup', text: `"${res.entry.name}" is already in your pot!` });
        setInput('');
        return;
      }
      sound.playTypoPrompt();
      setFeedback({ kind: 'typo', typed: res.typed, entry: res.entry });
      setInput('');
      return;
    }

    if (res.kind === 'tie') {
      sound.playTypoPrompt();
      setFeedback({ kind: 'tie', typed: res.typed, options: res.options });
      setInput('');
      return;
    }

    // Genuinely wrong answer -> BUST!
    triggerBust(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape' && feedback) {
      setFeedback(null);
    }
  };

  if (!started) {
    return (
      <div className="card hero-card" style={{ textAlign: 'center', alignItems: 'center', padding: '26px 20px' }}>
        <div className="eyebrow">{roundLabel}</div>
        <div style={{ fontSize: 52, lineHeight: 1 }}>{category.icon}</div>
        <h2 className="hero-heading">{category.prompt}</h2>
        <p className="hero-sub" style={{ maxWidth: 420 }}>
          {category.description}
        </p>
        <div className="daily-pills" style={{ justifyContent: 'center' }}>
          <span className="pill">⏱️ {ROUND_DURATION_SEC}s timer</span>
          <span className="pill">📚 {category.entries.length} valid answers</span>
          <span className="pill">💥 1 wrong = pot wiped</span>
        </div>
        <button className="btn-primary" onClick={handleStart} style={{ marginTop: 6, maxWidth: 320 }}>
          START ROUND
        </button>
      </div>
    );
  }

  const timeSec = Math.ceil(timeLeftMs / 1000);
  const pct = Math.max(0, Math.min(100, (timeLeftMs / (ROUND_DURATION_SEC * 1000)) * 100));
  const timerColor = timeSec <= 10 ? 'var(--danger)' : timeSec <= 20 ? 'var(--gold)' : 'var(--emerald)';
  const meterFilled = Math.min(10, answers.length);

  return (
    <div className={`play-shell ${busting ? 'bust-shake' : ''}`}>
      {/* Timer Bar */}
      <div className="timer-row">
        <div className="timer-track" aria-label="Time remaining">
          <div className="timer-fill" style={{ width: `${pct}%`, backgroundColor: timerColor }} />
        </div>
        <div className={`timer-text ${timeSec <= 10 ? 'urgent' : ''}`}>{timeSec}s</div>
      </div>

      {/* Big Bold Prompt */}
      <div className="prompt-banner">
        <div className="prompt-icon">{category.icon}</div>
        <div>
          <div className="prompt-meta">{roundLabel}</div>
          <div className="prompt-text">{category.prompt}</div>
        </div>
      </div>

      {/* Unbanked Pot + Cash Out */}
      <div className={`pot-panel ${busting ? 'busted' : ''}`}>
        {burst && !busting && (
          <div
            key={burst.id}
            className="score-burst"
            style={{ backgroundColor: 'rgba(11, 13, 18, 0.85)', border: `1px solid ${burst.color}`, color: burst.color }}
          >
            {burst.text}
          </div>
        )}

        <div className="pot-top-row">
          <div>
            <div className="pot-label">
              <span>{busting ? 'POT WIPED!' : 'UNBANKED POT'}</span>
              {multiplier > 1 && !busting && <span className="mult-badge">{multiplier}x STREAK</span>}
            </div>
            <div key={bumpKey} className={`pot-number ${busting ? 'shatter' : bumpKey > 0 ? 'bump' : ''}`}>
              {busting ? '0' : pot.toLocaleString()}
            </div>
          </div>

          <button
            type="button"
            className="btn-cashout"
            onClick={handleCashOut}
            disabled={pot <= 0 || busting}
          >
            CASH OUT
            {pot > 0 && !busting ? ` (+${pot.toLocaleString()})` : ''}
          </button>
        </div>

        {/* Escalating Stack Meter */}
        <div className="streak-meter">
          <div className="meter-bars" aria-hidden="true">
            {Array.from({ length: 10 }, (_, i) => (
              <div key={i} className={`meter-seg ${i < meterFilled && !busting ? 'filled' : ''}`} />
            ))}
          </div>
          <div className="meter-caption">
            <span>{answers.length} {answers.length === 1 ? 'answer' : 'answers'} stacked</span>
            <span>
              {nextMult
                ? `${nextMult.nextAt - answers.length} more for ${nextMult.nextMult}x multiplier`
                : 'MAX 2.0x MULTIPLIER ACTIVE 🔥'}
            </span>
          </div>
        </div>
      </div>

      {/* Inline Fair Feedback (Typo / Tie / Duplicate / Bust) */}
      {feedback?.kind === 'typo' && (
        <div className="feedback-banner typo" role="status">
          <span>
            Did you mean <strong>{feedback.entry.name}</strong>?
          </span>
          <div className="feedback-actions">
            <button
              type="button"
              className="btn-mini-yes"
              onClick={() => acceptEntry(feedback.entry, feedback.typed)}
            >
              Yes (Enter)
            </button>
            <button
              type="button"
              className="btn-mini-no"
              onClick={() => {
                setFeedback(null);
                inputRef.current?.focus();
              }}
            >
              No
            </button>
          </div>
        </div>
      )}

      {feedback?.kind === 'tie' && (
        <div className="feedback-banner typo" role="status">
          <span>Which one did you mean?</span>
          <div className="feedback-actions">
            {feedback.options.map((opt) => (
              <button
                key={opt.name}
                type="button"
                className="btn-mini-yes"
                onClick={() => acceptEntry(opt, feedback.typed)}
              >
                {opt.name}
              </button>
            ))}
            <button
              type="button"
              className="btn-mini-no"
              onClick={() => {
                setFeedback(null);
                inputRef.current?.focus();
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {feedback?.kind === 'dup' && (
        <div className="feedback-banner dup" role="status">
          <span>⚠️ {feedback.text}</span>
        </div>
      )}

      {feedback?.kind === 'bust' && (
        <div className="feedback-banner bust" role="alert">
          💥 BUSTED ON "{feedback.typed.toUpperCase()}" — LOST {feedback.lost.toLocaleString()} PTS!
        </div>
      )}

      {/* Fast Input Row */}
      <form className="input-row" onSubmit={handleSubmit} autoComplete="off">
        <input
          ref={inputRef}
          type="text"
          className="answer-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={feedback?.kind === 'typo' ? `Press Enter for ${feedback.entry.name} or type another...` : category.placeholder}
          disabled={busting}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="words"
          spellCheck={false}
          enterKeyHint="send"
        />
        <button type="submit" className="btn-submit" disabled={busting}>
          ADD
        </button>
      </form>

      {/* Stacked Answer Chips */}
      {answers.length > 0 && (
        <div className="pot-stack" aria-label="Accepted answers">
          {answers.map((a) => {
            const meta = TIER_META[a.entry.tier];
            return (
              <div
                key={a.entry.name}
                className="answer-chip"
                style={{ borderColor: meta.colorVar }}
              >
                <span className="tier-dot" style={{ backgroundColor: meta.colorVar }} />
                <span>{a.entry.name}</span>
                <span className="chip-pts" style={{ color: meta.colorVar }}>
                  +{a.awardedPoints}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

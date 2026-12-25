export type RarityTier = 1 | 2 | 3 | 4 | 5;

export interface AnswerEntry {
  name: string;
  aliases?: string[];
  tier: RarityTier;
}

export interface AmbiguousAlias {
  alias: string;
  options: string[];
}

export interface CategoryDataset {
  id: string;
  title: string;
  prompt: string;
  shortPrompt: string;
  icon: string;
  description: string;
  placeholder: string;
  allowSingleCharAlias?: boolean;
  blockedTerms?: string[];
  entries: AnswerEntry[];
  ambiguous?: AmbiguousAlias[];
}

export interface TierMeta {
  tier: RarityTier;
  label: string;
  points: number;
  emoji: string;
  colorVar: string;
}

export const TIER_META: Record<RarityTier, TierMeta> = {
  1: { tier: 1, label: 'Common', points: 100, emoji: '⚪', colorVar: 'var(--tier-1)' },
  2: { tier: 2, label: 'Uncommon', points: 250, emoji: '🟢', colorVar: 'var(--tier-2)' },
  3: { tier: 3, label: 'Rare', points: 500, emoji: '🔵', colorVar: 'var(--tier-3)' },
  4: { tier: 4, label: 'Deep Cut', points: 900, emoji: '🟣', colorVar: 'var(--tier-4)' },
  5: { tier: 5, label: 'Legendary', points: 1500, emoji: '🟡', colorVar: 'var(--tier-5)' },
};

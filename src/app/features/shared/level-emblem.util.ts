export type LevelEmblemTierId = 1 | 2 | 3 | 4 | 5 | 6;

export interface LevelEmblemTier {
  tier: LevelEmblemTierId;
  key: 'recruit' | 'soldier' | 'veteran' | 'elite' | 'master' | 'legend';
  /** Main rim / chevron color. */
  primary: string;
  /** Accent color for wings, gem and crown. */
  secondary: string;
  /** Number of chevrons stacked on the shield (1..4). */
  chevrons: number;
  hasWings: boolean;
  hasGem: boolean;
  hasCrown: boolean;
}

/**
 * Level -> emblem tier (Issue #18). Thresholds align with the existing rank titles
 * (levels 3, 6 and 12) and keep growing so the emblem always looks more prestigious:
 * 1-2 Recruit, 3-5 Soldier, 6-11 Veteran, 12-19 Elite, 20-34 Master, 35+ Legend.
 */
export function getLevelEmblemTier(level: number): LevelEmblemTier {
  const safe = Math.max(1, Math.round(Number.isFinite(level) ? level : 1));

  if (safe >= 35) {
    return {
      tier: 6,
      key: 'legend',
      primary: '#EC4899',
      secondary: '#FBBF24',
      chevrons: 4,
      hasWings: true,
      hasGem: false,
      hasCrown: true,
    };
  }
  if (safe >= 20) {
    return {
      tier: 5,
      key: 'master',
      primary: '#34D399',
      secondary: '#F59E0B',
      chevrons: 4,
      hasWings: true,
      hasGem: false,
      hasCrown: true,
    };
  }
  if (safe >= 12) {
    return {
      tier: 4,
      key: 'elite',
      primary: '#22D3EE',
      secondary: '#F59E0B',
      chevrons: 3,
      hasWings: true,
      hasGem: true,
      hasCrown: false,
    };
  }
  if (safe >= 6) {
    return {
      tier: 3,
      key: 'veteran',
      primary: '#F59E0B',
      secondary: '#FDE68A',
      chevrons: 3,
      hasWings: true,
      hasGem: false,
      hasCrown: false,
    };
  }
  if (safe >= 3) {
    return {
      tier: 2,
      key: 'soldier',
      primary: '#94A3B8',
      secondary: '#CBD5E1',
      chevrons: 2,
      hasWings: false,
      hasGem: false,
      hasCrown: false,
    };
  }
  return {
    tier: 1,
    key: 'recruit',
    primary: '#CD7F32',
    secondary: '#E8A867',
    chevrons: 1,
    hasWings: false,
    hasGem: false,
    hasCrown: false,
  };
}

import { describe, expect, it } from 'vitest';
import { getLevelEmblemTier } from './level-emblem.util';

describe('getLevelEmblemTier', () => {
  const boundaryCases = [
    { level: 2, tier: 1, key: 'recruit', chevrons: 1, wings: false, gem: false, crown: false },
    { level: 3, tier: 2, key: 'soldier', chevrons: 2, wings: false, gem: false, crown: false },
    { level: 5, tier: 2, key: 'soldier', chevrons: 2, wings: false, gem: false, crown: false },
    { level: 6, tier: 3, key: 'veteran', chevrons: 3, wings: true, gem: false, crown: false },
    { level: 11, tier: 3, key: 'veteran', chevrons: 3, wings: true, gem: false, crown: false },
    { level: 12, tier: 4, key: 'elite', chevrons: 3, wings: true, gem: true, crown: false },
    { level: 19, tier: 4, key: 'elite', chevrons: 3, wings: true, gem: true, crown: false },
    { level: 20, tier: 5, key: 'master', chevrons: 4, wings: true, gem: false, crown: true },
    { level: 34, tier: 5, key: 'master', chevrons: 4, wings: true, gem: false, crown: true },
    { level: 35, tier: 6, key: 'legend', chevrons: 4, wings: true, gem: false, crown: true },
  ];

  for (const c of boundaryCases) {
    it(`level ${c.level} maps to tier ${c.tier} (${c.key})`, () => {
      const result = getLevelEmblemTier(c.level);
      expect(result.tier).toBe(c.tier);
      expect(result.key).toBe(c.key);
      expect(result.chevrons).toBe(c.chevrons);
      expect(result.hasWings).toBe(c.wings);
      expect(result.hasGem).toBe(c.gem);
      expect(result.hasCrown).toBe(c.crown);
    });
  }

  it('clamps invalid input to level 1 and rounds decimals', () => {
    expect(getLevelEmblemTier(0).tier).toBe(1);
    expect(getLevelEmblemTier(-5).tier).toBe(1);
    expect(getLevelEmblemTier(Number.NaN).tier).toBe(1);
    expect(getLevelEmblemTier(2.6).tier).toBe(2);
  });

  it('never decreases tier or chevrons as the level grows', () => {
    for (let level = 1; level < 60; level += 1) {
      const current = getLevelEmblemTier(level);
      const next = getLevelEmblemTier(level + 1);
      expect(next.tier).toBeGreaterThanOrEqual(current.tier);
      expect(next.chevrons).toBeGreaterThanOrEqual(current.chevrons);
    }
  });

  it('uses a distinct primary color for every tier', () => {
    const colors = [1, 3, 6, 12, 20, 35].map((l) => getLevelEmblemTier(l).primary);
    expect(new Set(colors).size).toBe(6);
  });
});

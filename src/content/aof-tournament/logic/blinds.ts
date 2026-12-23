import { DEFAULT_DYNAMIC_N, DEFAULT_LEVELS, DEFAULT_LEVEL_SEC, LIMITS } from '../constants';
import type { BlindSettings } from '../types';

export function defaultSettings(): BlindSettings {
  return {
    mode: 'dynamic',
    levelSec: DEFAULT_LEVEL_SEC,
    levels: DEFAULT_LEVELS.slice(),
    n: DEFAULT_DYNAMIC_N,
  };
}

export function levelIndex(elapsedMs: number, levelSec: number, levelCount: number): number {
  const idx = Math.floor(Math.max(0, elapsedMs) / (levelSec * 1000));
  return Math.min(idx, levelCount - 1);
}

export function dynamicSb(totalChips: number, n: number, remaining: number): number {
  return Math.ceil(totalChips / (2 * n * remaining));
}

export interface BlindAmounts {
  sb: number;
  bb: number;
  level: number | null;
}

export function blindsForHand(
  settings: BlindSettings,
  elapsedMs: number,
  totalChips: number,
  remaining: number,
): BlindAmounts {
  if (settings.mode === 'dynamic') {
    const sb = dynamicSb(totalChips, settings.n, remaining);
    return { sb, bb: sb * 2, level: null };
  }
  const level = levelIndex(elapsedMs, settings.levelSec, settings.levels.length);
  const sb = settings.levels[level];
  return { sb, bb: sb * 2, level };
}

export interface SettingsCheck {
  errors: string[];
  warnings: string[];
}

export function validateSettings(s: BlindSettings): SettingsCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (s.mode === 'normal') {
    if (!Number.isFinite(s.levelSec) || s.levelSec < LIMITS.levelSecMin || s.levelSec > LIMITS.levelSecMax)
      errors.push(`1 レベルの長さは ${LIMITS.levelSecMin}〜${LIMITS.levelSecMax} 秒にしてください`);
    if (s.levels.length < LIMITS.levelsMin || s.levels.length > LIMITS.levelsMax)
      errors.push(`レベル数は ${LIMITS.levelsMin}〜${LIMITS.levelsMax} にしてください`);
    s.levels.forEach((v, i) => {
      if (!Number.isInteger(v) || v < 1) errors.push(`Lv ${i + 1}: BB は 2 以上の偶数にしてください`);
      else if (i > 0 && v < s.levels[i - 1]) warnings.push(`Lv ${i + 1}: BB が前のレベルより低くなっています`);
    });
  } else if (!Number.isInteger(s.n) || s.n < LIMITS.nMin || s.n > LIMITS.nMax) {
    errors.push(`n は ${LIMITS.nMin}〜${LIMITS.nMax} の整数にしてください`);
  }
  return { errors, warnings };
}

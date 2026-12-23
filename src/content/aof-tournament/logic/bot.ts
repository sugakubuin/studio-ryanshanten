import { rankOf, suitOf } from './cards';

/** ホールカードの強さ(0〜約0.75)。ペア・高いカード・スーテッド・コネクターを加点する。 */
export function handStrength(hole: readonly string[]): number {
  const a = rankOf(hole[0]);
  const b = rankOf(hole[1]);
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  if (hi === lo) return 0.5 + (hi / 12) * 0.45;
  let s = ((hi * 0.6 + lo * 0.4) / 12) * 0.6;
  if (suitOf(hole[0]) === suitOf(hole[1])) s += 0.05;
  if (hi - lo <= 2) s += 0.04;
  return s;
}

/**
 * bot の押し引き。スタックが BB 換算で浅いほど広く押す。
 * rng は 0 以上 1 未満の乱数(テスト用に差し替え可能)。
 */
export function botDecision(hole: readonly string[], stackBB: number, rng: () => number = Math.random): 'allin' | 'fold' {
  const shortness = Math.min(1, Math.max(0, (20 - stackBB) / 20));
  const threshold = 0.42 - shortness * 0.2;
  const noise = (rng() - 0.5) * 0.15;
  return handStrength(hole) + noise >= threshold ? 'allin' : 'fold';
}

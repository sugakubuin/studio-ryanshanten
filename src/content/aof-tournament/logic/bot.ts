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

/** 判断の材料になる、その場の状況(金額は BB 換算)。 */
export interface BotContext {
  /** これから行動する(まだ降りていない・オールインでもない)プレイヤーの人数。後ろが少ないほどレイトポジション */
  behind: number;
  /** 自分より前に入っているオールインの数(自分のベットを上回るもの) */
  allinsAhead: number;
  /** 追加で賭ける額(相手のオールインが小さければ、その分まで) */
  risk: number;
  /** 現在のポット(ブラインドとオールイン済みのチップの合計) */
  pot: number;
}

/**
 * bot の押し引き。
 * - まだ誰もオールインしていないとき: スタックが浅いほど、またレイトポジションほど広く押す。
 * - 先にオールインが入っているとき: ポットオッズ(賭ける額 ÷ 賭ける額+ポット)から必要な強さを決め、
 *   相手が複数いるほど絞る。
 * rng は 0 以上 1 未満の乱数(テスト用に差し替え可能)。
 */
export function botDecision(
  hole: readonly string[],
  stackBB: number,
  rng: () => number = Math.random,
  ctx?: BotContext,
): 'allin' | 'fold' {
  let threshold: number;
  if (ctx && ctx.allinsAhead > 0) {
    const need = ctx.risk / (ctx.risk + ctx.pot);
    threshold = 0.22 + 0.55 * need + 0.06 * (ctx.allinsAhead - 1);
    // 後ろにまだ行動する人がいるほど、さらに強い手が出てくる
    threshold += 0.02 * ctx.behind;
  } else {
    const shortness = Math.min(1, Math.max(0, (20 - stackBB) / 20));
    threshold = 0.36 - shortness * 0.2;
    // 後ろが 2 人のときを基準に、少ないほど広く、多いほど狭く
    if (ctx) threshold += 0.03 * (ctx.behind - 2);
  }
  threshold = Math.min(0.9, Math.max(0.12, threshold));
  const noise = (rng() - 0.5) * 0.15;
  return handStrength(hole) + noise >= threshold ? 'allin' : 'fold';
}

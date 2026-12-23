import type { Uid } from '../types';

export interface PotCalc {
  amount: number;
  eligible: Uid[];
}

export interface PotResult {
  refund: { uid: Uid; amount: number } | null;
  pots: PotCalc[];
}

/**
 * 仕様 4.6。bets は全員(フォールド済みを含む)の賭け額、active はフォールドしていない人。
 * 最後のポットには、アクティブの最大額を超えるフォールド者の端数も含め、総額を保存する。
 */
export function computePots(bets: Record<Uid, number>, active: readonly Uid[]): PotResult {
  const b: Record<Uid, number> = { ...bets };
  let refund: PotResult['refund'] = null;

  const activeBets = active.map((u) => b[u] ?? 0);
  const max = Math.max(...activeBets);
  const topPlayers = active.filter((u) => (b[u] ?? 0) === max);
  if (topPlayers.length === 1) {
    const top = topPlayers[0];
    let second = 0;
    for (const u of Object.keys(b)) if (u !== top) second = Math.max(second, b[u]);
    if (max > second) {
      refund = { uid: top, amount: max - second };
      b[top] = second;
    }
  }

  const levels = Array.from(new Set(active.map((u) => b[u] ?? 0)))
    .filter((v) => v > 0)
    .sort((x, y) => x - y);
  const pots: PotCalc[] = [];
  let prev = 0;
  levels.forEach((lv, idx) => {
    const isLast = idx === levels.length - 1;
    let amount = 0;
    for (const u of Object.keys(b)) {
      const v = b[u];
      const hi = isLast ? v : Math.min(v, lv);
      if (hi > prev) amount += hi - prev;
    }
    const eligible = active.filter((u) => (b[u] ?? 0) >= lv);
    if (amount > 0) pots.push({ amount, eligible });
    prev = lv;
  });
  return { refund, pots };
}

/**
 * 仕様 4.9。winners は獲得者(同点の人たち)、orderFromButton はボタンの左隣から時計回りの全 uid。
 * 余りは早い勝者から 1 点ずつ。
 */
export function splitPot(
  amount: number,
  winners: readonly Uid[],
  orderFromButton: readonly Uid[],
): Record<Uid, number> {
  const out: Record<Uid, number> = {};
  const ordered = orderFromButton.filter((u) => winners.includes(u));
  const base = Math.floor(amount / ordered.length);
  let rem = amount - base * ordered.length;
  for (const u of ordered) {
    out[u] = base + (rem > 0 ? 1 : 0);
    if (rem > 0) rem--;
  }
  return out;
}

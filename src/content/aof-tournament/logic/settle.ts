import { describe, evaluate } from './evaluate';
import { splitPot } from './pots';
import type { HandResultPub, PotPub, Uid } from '../types';

export interface SettleInput {
  order: Uid[];
  seats: Record<Uid, number>;
  seatCount: number;
  button: number;
  active: Uid[];
  showdown: boolean;
  pots: PotPub[];
  refund: { uid: Uid; amount: number } | null;
  holes: Record<Uid, string[]>;
  board: string[];
}

export interface SettleOutput {
  pots: PotPub[];
  /** uid → 受け取った額(返却を含む) */
  won: Record<Uid, number>;
  results: Record<Uid, HandResultPub>;
}

/** 仕様 4.9: ポットごとに最強の役が獲得し、余りはボタンの左隣から時計回りで早い勝者へ。 */
export function settleHand(i: SettleInput): SettleOutput {
  const fromButton = i.order
    .slice()
    .sort((a, b) => {
      const da = (i.seats[a] - i.button - 1 + i.seatCount * 2) % i.seatCount;
      const db = (i.seats[b] - i.button - 1 + i.seatCount * 2) % i.seatCount;
      return da - db;
    });
  const scores: Record<Uid, number> = {};
  if (i.showdown) for (const u of i.active) scores[u] = evaluate(i.holes[u].concat(i.board));

  const won: Record<Uid, number> = {};
  const pots = i.pots.map((p) => {
    let winners: Uid[];
    if (!i.showdown) winners = [i.active[0]];
    else {
      let best = -1;
      winners = [];
      for (const u of p.eligible) {
        if (scores[u] > best) {
          best = scores[u];
          winners = [u];
        } else if (scores[u] === best) winners.push(u);
      }
    }
    const split = splitPot(p.amount, winners, fromButton);
    for (const [u, v] of Object.entries(split)) won[u] = (won[u] ?? 0) + v;
    return { ...p, winners };
  });
  if (i.refund) won[i.refund.uid] = (won[i.refund.uid] ?? 0) + i.refund.amount;

  const results: Record<Uid, HandResultPub> = {};
  for (const [u, v] of Object.entries(won)) {
    results[u] = { won: v, ...(i.showdown && scores[u] !== undefined ? { handName: describe(scores[u]) } : {}) };
  }
  if (i.showdown) for (const u of i.active) if (!results[u]) results[u] = { won: 0, handName: describe(scores[u]) };
  return { pots, won, results };
}

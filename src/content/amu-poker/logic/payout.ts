import { cryptoInt, type Rng } from '../../aof-tournament/logic/cards';
import { describe, evaluate } from '../../aof-tournament/logic/evaluate';
import { shuffle } from '../../aof-tournament/logic/cards';
import { UNIT } from '../constants';
import type { BoardResult, Uid } from '../types';

/** 参加者数に応じたボード数(3 人 = 2、4〜6 人 = 3) */
export function boardCountFor(players: number): number {
  return players <= 3 ? 2 : 3;
}

/**
 * 取り分を勝者で等分する。10 点単位で割り切れない分は、
 * 勝者の中から別々の人にランダムで 10 点ずつ配る。
 */
export function distribute(share: number, winners: readonly Uid[], rng: Rng = cryptoInt): Record<Uid, number> {
  const out: Record<Uid, number> = {};
  const w = winners.length;
  if (w === 0) return out;
  const base = Math.floor(share / w / UNIT) * UNIT;
  const rem = share - base * w;
  for (const u of winners) out[u] = base;
  const extra = rem / UNIT;
  const lucky = shuffle(winners, rng).slice(0, extra);
  for (const u of lucky) out[u] += UNIT;
  return out;
}

export interface SettleInput {
  order: readonly Uid[];
  holes: Record<Uid, readonly string[]>;
  /** 5 枚そろった各ボード */
  boards: readonly (readonly string[])[];
  /** 参加者ごとに選んだボード番号 */
  choices: Record<Uid, number>;
  pot: number;
}

export interface Settled {
  results: BoardResult[];
  /** 受け取った点(アンティは含まない)。全員分を含む */
  payouts: Record<Uid, number>;
}

/** 仕様 7〜8: ボードごとに勝者を決め、ポットを分配する。 */
export function settle(input: SettleInput, rng: Rng = cryptoInt): Settled {
  const { order, holes, boards, choices, pot } = input;
  const chosen: Uid[][] = boards.map(() => []);
  for (const u of order) chosen[choices[u]]?.push(u);
  const used = chosen.filter((c) => c.length > 0).length;
  const payouts: Record<Uid, number> = {};
  for (const u of order) payouts[u] = 0;

  const share = used > 0 ? Math.floor(pot / used / UNIT) * UNIT : 0;
  // 等分で出る端数は、最初に使われたボードに足す(通常のルールでは発生しない)
  let leftover = used > 0 ? pot - share * used : 0;

  const results: BoardResult[] = boards.map((board, i) => {
    const group = chosen[i];
    if (group.length === 0) return { chosenBy: [], winners: [], share: 0, hands: {} };
    const hands: Record<Uid, string> = {};
    let winners: Uid[];
    if (group.length === 1) {
      winners = group.slice();
    } else {
      const scores = group.map((u) => ({ u, s: evaluate([...holes[u], ...board]) }));
      const best = Math.max(...scores.map((x) => x.s));
      winners = scores.filter((x) => x.s === best).map((x) => x.u);
      for (const x of scores) hands[x.u] = describe(x.s);
    }
    const mine = share + leftover;
    leftover = 0;
    const got = distribute(mine, winners, rng);
    for (const [u, v] of Object.entries(got)) payouts[u] += v;
    return { chosenBy: group, winners, share: mine, hands };
  });
  return { results, payouts };
}

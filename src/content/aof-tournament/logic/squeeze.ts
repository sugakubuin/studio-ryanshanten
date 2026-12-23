import { makeDeck } from './cards';
import { evaluate } from './evaluate';
import type { PotPub, Uid } from '../types';

export interface RiverOutcome {
  card: string;
  /** potIndex → 勝者(同点なら複数) */
  winners: Uid[][];
}

/**
 * 仕様 4.7.1。ターンまで公開した時点の公開情報だけで、リバー候補ごとに各ポットの勝者を求める。
 * shown: アクティブ全員のホールカード(公開済み)。board: 4枚。
 */
export function analyzeRivers(
  shown: Record<Uid, string[]>,
  board: readonly string[],
  pots: readonly Pick<PotPub, 'eligible'>[],
): RiverOutcome[] {
  const known = new Set<string>([...board, ...Object.values(shown).flat()]);
  const cands = makeDeck().filter((c) => !known.has(c));
  return cands.map((card) => {
    const full = board.concat(card);
    const scores: Record<Uid, number> = {};
    for (const u of Object.keys(shown)) scores[u] = evaluate(shown[u].concat(full));
    const winners = pots.map((p) => {
      let best = -1;
      let w: Uid[] = [];
      for (const u of p.eligible) {
        const s = scores[u];
        if (s > best) {
          best = s;
          w = [u];
        } else if (s === best) w.push(u);
      }
      return w;
    });
    return { card, winners };
  });
}

/** リバー次第で、いずれかのポットの勝者(単独かチョップかを含む)が変わるか。 */
export function needsSqueeze(outcomes: readonly RiverOutcome[]): boolean {
  if (outcomes.length === 0) return false;
  const key = (o: RiverOutcome) => o.winners.map((w) => w.slice().sort().join(',')).join('|');
  const first = key(outcomes[0]);
  return outcomes.some((o) => key(o) !== first);
}

export interface MyRivers {
  potIndex: number;
  win: string[];
  chop: string[];
  lose: string[];
}

/** 自分に獲得権のあるポットごとの、勝てるリバー一覧。 */
export function myWinningRivers(
  outcomes: readonly RiverOutcome[],
  pots: readonly Pick<PotPub, 'eligible'>[],
  me: Uid,
): MyRivers[] {
  const out: MyRivers[] = [];
  pots.forEach((p, i) => {
    if (!p.eligible.includes(me)) return;
    const win: string[] = [];
    const chop: string[] = [];
    const lose: string[] = [];
    for (const o of outcomes) {
      const w = o.winners[i];
      if (!w.includes(me)) {
        lose.push(o.card);
        continue;
      }
      (w.length === 1 ? win : chop).push(o.card);
    }
    out.push({ potIndex: i, win, chop, lose });
  });
  return out;
}

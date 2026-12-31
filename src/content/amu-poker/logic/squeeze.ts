import { makeDeck } from '../../aof-tournament/logic/cards';
import { evaluate } from '../../aof-tournament/logic/evaluate';
import type { RiverOutcome } from '../../aof-tournament/logic/squeeze';
import type { Uid } from '../types';

/**
 * 1 つのボードを選んだ人たち(group)の、リバー候補ごとの勝者。ターンまでの公開情報だけで求める。
 * board: そのボードのターンまでの 4 枚。dead: 見えているカード(全員のハンドと全ボードの公開済みカード)。
 * リバー次第で勝者が変わらなければ(ドローイングデッド)、スクイーズは要らない。
 * 戻り値は AoF のスクイーズと同じ形(ポットは 1 つ)なので、needsSqueeze / myWinningRivers がそのまま使える。
 */
export function analyzeBoardRivers(
  group: Record<Uid, readonly string[]>,
  board: readonly string[],
  dead: readonly string[],
): RiverOutcome[] {
  const known = new Set<string>([...board, ...dead, ...Object.values(group).flat()]);
  const uids = Object.keys(group);
  return makeDeck()
    .filter((c) => !known.has(c))
    .map((card) => {
      const full = board.concat(card);
      let best = -1;
      let w: Uid[] = [];
      for (const u of uids) {
        const s = evaluate(group[u].concat(full));
        if (s > best) {
          best = s;
          w = [u];
        } else if (s === best) w.push(u);
      }
      return { card, winners: [w] };
    });
}

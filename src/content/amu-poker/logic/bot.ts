import { cryptoInt, type Rng } from '../../aof-tournament/logic/cards';
import { evaluate } from '../../aof-tournament/logic/evaluate';

/** bot の Choice: フロップ込みの手札が最も強いボードを、8 割の確率で選ぶ。 */
export function pickBoard(hole: readonly string[], flops: readonly (readonly string[])[], rng: Rng = cryptoInt): number {
  if (rng(10) < 2) return rng(flops.length);
  let best = 0;
  let bestScore = -1;
  flops.forEach((f, i) => {
    const s = evaluate([...hole, ...f]);
    if (s > bestScore) {
      bestScore = s;
      best = i;
    }
  });
  return best;
}

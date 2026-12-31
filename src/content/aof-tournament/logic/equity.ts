import { cryptoInt, makeDeck } from './cards';
import { evaluate } from './evaluate';

export interface EquityInput {
  /** アクティブ全員の公開済みホールカード */
  holes: string[][];
  board: string[];
  /** モンテカルロの試行回数 */
  samples?: number;
  rng?: (max: number) => number;
  /** 場に出ないことが分かっているカード(他のボードや他のプレイヤーの手札など) */
  dead?: string[];
}

/**
 * 仕様 8.5: メインポットの取り分の期待値(チョップは按分)。
 * 公開済みカード以外の全カードから未公開のボードを補う。
 */
export function computeEquity({ holes, board, samples = 20000, rng = cryptoInt, dead = [] }: EquityInput): number[] {
  const known = new Set<string>([...board, ...holes.flat(), ...dead]);
  const rest = makeDeck().filter((c) => !known.has(c));
  const need = 5 - board.length;
  const shares = new Array<number>(holes.length).fill(0);
  let total = 0;

  const settle = (extra: string[]) => {
    const full = board.concat(extra);
    let best = -1;
    let winners: number[] = [];
    holes.forEach((h, i) => {
      const s = evaluate(h.concat(full));
      if (s > best) {
        best = s;
        winners = [i];
      } else if (s === best) winners.push(i);
    });
    for (const w of winners) shares[w] += 1 / winners.length;
    total++;
  };

  const combos = need === 0 ? 1 : need === 1 ? rest.length : need === 2 ? (rest.length * (rest.length - 1)) / 2 : binom(rest.length, need);
  if (need === 0) settle([]);
  else if (combos <= 120000) {
    const pick: string[] = [];
    const rec = (start: number) => {
      if (pick.length === need) {
        settle(pick.slice());
        return;
      }
      for (let i = start; i < rest.length; i++) {
        pick.push(rest[i]);
        rec(i + 1);
        pick.pop();
      }
    };
    rec(0);
  } else {
    const pool = rest.slice();
    for (let t = 0; t < samples; t++) {
      const extra: string[] = [];
      for (let k = 0; k < need; k++) {
        const j = k + rng(pool.length - k);
        [pool[k], pool[j]] = [pool[j], pool[k]];
        extra.push(pool[k]);
      }
      settle(extra);
    }
  }
  return shares.map((s) => s / total);
}

function binom(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

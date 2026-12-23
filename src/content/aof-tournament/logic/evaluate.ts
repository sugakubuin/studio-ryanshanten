import { RANKS } from './cards';

/**
 * 7枚(以下でも可)から最強5枚を選び、比較可能な整数スコアにする。
 * score = category << 20 | 5つの4bitキー。大きいほど強い。
 * category: 9=SF 8=quads 7=full 6=flush 5=straight 4=trips 3=two pair 2=pair 1=high
 */
export function evaluate(cards: readonly string[]): number {
  const rc = new Array<number>(13).fill(0);
  const bySuit: Record<string, number[]> = { s: [], h: [], d: [], c: [] };
  for (const c of cards) {
    const r = RANKS.indexOf(c[0]);
    rc[r]++;
    bySuit[c[1]].push(r);
  }

  const pack = (cat: number, keys: number[]) => {
    let s = cat;
    for (let i = 0; i < 5; i++) s = (s << 4) | (keys[i] ?? 0);
    return s;
  };

  // ストレート判定(ランクの存在マスクから最高位を返す。A-2-3-4-5 は 3 を返す)
  const straightHigh = (present: boolean[]): number => {
    for (let hi = 12; hi >= 4; hi--) {
      let ok = true;
      for (let k = 0; k < 5; k++) if (!present[hi - k]) { ok = false; break; }
      if (ok) return hi;
    }
    if (present[12] && present[0] && present[1] && present[2] && present[3]) return 3;
    return -1;
  };

  // フラッシュ / ストレートフラッシュ
  for (const s of ['s', 'h', 'd', 'c']) {
    const ranks = bySuit[s];
    if (ranks.length >= 5) {
      const present = new Array<boolean>(13).fill(false);
      for (const r of ranks) present[r] = true;
      const sf = straightHigh(present);
      if (sf >= 0) return pack(9, [sf]);
      const sorted = ranks.slice().sort((a, b) => b - a).slice(0, 5);
      return pack(6, sorted);
    }
  }

  const quads: number[] = [];
  const trips: number[] = [];
  const pairs: number[] = [];
  const singles: number[] = [];
  for (let r = 12; r >= 0; r--) {
    if (rc[r] === 4) quads.push(r);
    else if (rc[r] === 3) trips.push(r);
    else if (rc[r] === 2) pairs.push(r);
    else if (rc[r] === 1) singles.push(r);
  }
  const allRanksDesc = [...quads, ...trips, ...pairs, ...singles].sort((a, b) => b - a);

  if (quads.length) {
    const kicker = allRanksDesc.find((r) => r !== quads[0]) ?? 0;
    return pack(8, [quads[0], kicker]);
  }
  if (trips.length && (trips.length > 1 || pairs.length)) {
    const pair = trips.length > 1 ? Math.max(trips[1], pairs[0] ?? -1) : pairs[0];
    return pack(7, [trips[0], pair]);
  }
  const present = rc.map((n) => n > 0);
  const st = straightHigh(present);
  if (st >= 0) return pack(5, [st]);
  if (trips.length) {
    const kick = allRanksDesc.filter((r) => r !== trips[0]).slice(0, 2);
    return pack(4, [trips[0], ...kick]);
  }
  if (pairs.length >= 2) {
    const kick = allRanksDesc.find((r) => r !== pairs[0] && r !== pairs[1]) ?? 0;
    return pack(3, [pairs[0], pairs[1], kick]);
  }
  if (pairs.length === 1) {
    const kick = allRanksDesc.filter((r) => r !== pairs[0]).slice(0, 3);
    return pack(2, [pairs[0], ...kick]);
  }
  return pack(1, allRanksDesc.slice(0, 5));
}

export function category(score: number): number {
  return score >> 20;
}

const RANK_NAME = ['Twos', 'Threes', 'Fours', 'Fives', 'Sixes', 'Sevens', 'Eights', 'Nines', 'Tens', 'Jacks', 'Queens', 'Kings', 'Aces'];
const RANK_SINGLE = ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace'];

export function describe(score: number): string {
  const cat = score >> 20;
  const k = (i: number) => (score >> (4 * (4 - i))) & 15;
  switch (cat) {
    case 9:
      return k(0) === 12 ? 'Royal Flush' : `Straight Flush, ${RANK_SINGLE[k(0)]} high`;
    case 8:
      return `Four of a Kind, ${RANK_NAME[k(0)]}`;
    case 7:
      return `Full House, ${RANK_NAME[k(0)]} full of ${RANK_NAME[k(1)]}`;
    case 6:
      return `Flush, ${RANK_SINGLE[k(0)]} high`;
    case 5:
      return `Straight, ${RANK_SINGLE[k(0)]} high`;
    case 4:
      return `Three of a Kind, ${RANK_NAME[k(0)]}`;
    case 3:
      return `Two Pair, ${RANK_NAME[k(0)]} and ${RANK_NAME[k(1)]}`;
    case 2:
      return `Pair of ${RANK_NAME[k(0)]}`;
    default:
      return `High Card, ${RANK_SINGLE[k(0)]}`;
  }
}

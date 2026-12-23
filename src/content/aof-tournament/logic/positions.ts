import type { Rng } from './cards';
import { cryptoInt } from './cards';

export interface Positions {
  button: number;
  /** null = SB の席が空席(支払いなし) */
  sb: number | null;
  bb: number;
}

function nextAlive(from: number, alive: ReadonlySet<number>, seatCount: number): number {
  for (let i = 1; i <= seatCount; i++) {
    const s = (from + i) % seatCount;
    if (alive.has(s)) return s;
  }
  return from;
}

/**
 * 仕様 4.2。seat は 0..seatCount-1 を時計回りに並べた席番号。
 * prev が null なら初回(ボタンをランダム)。
 */
export function nextPositions(
  prev: Positions | null,
  aliveSeats: readonly number[],
  seatCount: number,
  rng: Rng = cryptoInt,
): Positions {
  const alive = new Set(aliveSeats);
  if (!prev) {
    const sorted = aliveSeats.slice().sort((a, b) => a - b);
    const button = sorted[rng(sorted.length)];
    if (sorted.length === 2) {
      // ヘッズアップ: ボタンが SB を兼ねる
      return { button, sb: button, bb: nextAlive(button, alive, seatCount) };
    }
    const sb = nextAlive(button, alive, seatCount);
    return { button, sb, bb: nextAlive(sb, alive, seatCount) };
  }
  const bb = nextAlive(prev.bb, alive, seatCount);
  if (alive.size === 2) {
    const other = nextAlive(bb, alive, seatCount);
    return { button: other, sb: other, bb };
  }
  return {
    bb,
    sb: alive.has(prev.bb) ? prev.bb : null,
    button: prev.sb ?? prev.button,
  };
}

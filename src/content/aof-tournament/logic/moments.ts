import { category, evaluate } from './evaluate';
import { rankOf } from './cards';
import type { MomentItem, MomentKind, Uid } from '../types';

/** 演出の長さ(ms)。ボードの待機時間もこれに合わせて延ばす。 */
export const FX_MS: Record<MomentKind, number> = {
  pair: 1000,
  twopair: 1300,
  trips: 1600,
  set: 1900,
  straight: 2000,
  flush: 2000,
  fullhouse: 2300,
  quads: 2700,
  straightflush: 3100,
  royal: 3800,
};

/** 大きい演出ほど優先(同時に出るときは最も大きいものを主役にする) */
export const FX_PRIORITY: MomentKind[] = [
  'royal', 'straightflush', 'quads', 'fullhouse', 'flush', 'straight', 'set', 'trips', 'twopair', 'pair',
];

export function fxWaitMs(items: readonly MomentItem[], baseMs: number): number {
  if (items.length === 0) return baseMs;
  return Math.max(baseMs, Math.max(...items.map((i) => FX_MS[i.kind])) + 300);
}

export interface MomentInput {
  /** アクティブ全員の公開済みホールカード */
  shown: Record<Uid, string[]>;
  prevBoard: string[];
  board: string[];
  /** 公開済みカードだけで計算した勝率(ボードが開く前 / 開いた後) */
}

function kindOf(score: number, hole: string[]): MomentKind | null {
  const cat = category(score);
  switch (cat) {
    case 9:
      return ((score >> 16) & 15) === 12 ? 'royal' : 'straightflush';
    case 8: return 'quads';
    case 7: return 'fullhouse';
    case 6: return 'flush';
    case 5: return 'straight';
    case 4: return rankOf(hole[0]) === rankOf(hole[1]) ? 'set' : 'trips';
    case 3: return 'twopair';
    case 2: return 'pair';
    default: return null;
  }
}

/**
 * ボードが開いた瞬間の「ヒット」を検出する。
 * 役が上がり、かつボードだけでは作れない役(= ホールカードを使った役)になったときに出す。
 */
export function detectMoments(i: MomentInput): MomentItem[] {
  const out: MomentItem[] = [];
  const boardCat = i.board.length >= 3 ? category(evaluate(i.board)) : 0;
  for (const [uid, hole] of Object.entries(i.shown)) {
    const before = category(evaluate(hole.concat(i.prevBoard)));
    const afterScore = evaluate(hole.concat(i.board));
    const after = category(afterScore);
    if (after > before && after > boardCat) {
      const kind = kindOf(afterScore, hole);
      if (kind) out.push({ kind, uid });
    }
  }
  return out.sort((a, b) => FX_PRIORITY.indexOf(a.kind) - FX_PRIORITY.indexOf(b.kind));
}

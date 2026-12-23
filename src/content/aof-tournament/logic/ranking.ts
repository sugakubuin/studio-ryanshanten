import type { Uid } from '../types';

/**
 * 仕様 4.10。remainingBefore: そのハンド開始時の残存人数。
 * eliminated: 同ハンドの脱落者とハンド開始時スタック。
 * 戻り値: uid → 順位(同額は同順位、次の順位は飛ばす)。
 */
export function rankEliminated(
  remainingBefore: number,
  eliminated: readonly { uid: Uid; startStack: number }[],
): Record<Uid, number> {
  const out: Record<Uid, number> = {};
  for (const e of eliminated) {
    const smaller = eliminated.filter((o) => o.startStack < e.startStack).length;
    out[e.uid] = remainingBefore - smaller;
  }
  return out;
}

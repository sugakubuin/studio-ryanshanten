import type { Act, Uid } from '../types';

/** ハンド進行の純ロジック。UI・Firebase に依存しない。 */
export interface HandCore {
  /** 席番号 */
  seats: Record<Uid, number>;
  stacks: Record<Uid, number>;
  bets: Record<Uid, number>;
  acts: Record<Uid, Act>;
  /** 行動順(BB の左隣から時計回り、BB が最後) */
  order: Uid[];
}

export interface BlindSetup {
  players: readonly { uid: Uid; seat: number; stack: number }[];
  button: number;
  sb: number | null;
  bb: number;
  sbAmt: number;
  bbAmt: number;
}

/** 仕様 4.3 / 4.5: ブラインド徴収と行動順の決定。 */
export function setupHand(s: BlindSetup): HandCore {
  const seats: Record<Uid, number> = {};
  const stacks: Record<Uid, number> = {};
  const bets: Record<Uid, number> = {};
  for (const p of s.players) {
    seats[p.uid] = p.seat;
    stacks[p.uid] = p.stack;
    bets[p.uid] = 0;
  }
  const pay = (seat: number | null, amt: number) => {
    if (seat === null) return;
    const p = s.players.find((x) => x.seat === seat);
    if (!p) return;
    const paid = Math.min(amt, stacks[p.uid]);
    stacks[p.uid] -= paid;
    bets[p.uid] += paid;
  };
  pay(s.sb, s.sbAmt);
  pay(s.bb, s.bbAmt);

  const bySeat = s.players.slice().sort((a, b) => a.seat - b.seat);
  const bbIdx = bySeat.findIndex((p) => p.seat === s.bb);
  const order: Uid[] = [];
  for (let i = 1; i <= bySeat.length; i++) order.push(bySeat[(bbIdx + i) % bySeat.length].uid);

  const acts: Record<Uid, Act> = {};
  for (const u of order) if (stacks[u] === 0) acts[u] = 'allin';
  return { seats, stacks, bets, acts, order };
}

export function activeUids(core: Pick<HandCore, 'order' | 'acts'>): Uid[] {
  return core.order.filter((u) => core.acts[u] !== 'fold');
}

/**
 * 次に選択が必要なプレイヤーを返す。選択不要のプレイヤー(4.5)には 'skip' を記録して進む。
 * アクションが終了した場合は null。cursor は order 上の位置。
 */
export function advance(core: HandCore, cursor: number): { actor: Uid | null; cursor: number } {
  let i = cursor;
  while (i < core.order.length) {
    if (activeUids(core).length <= 1) return { actor: null, cursor: core.order.length };
    const u = core.order[i];
    if (core.acts[u] === 'fold' || core.acts[u] === 'skip' || core.stacks[u] === 0) {
      i++;
      continue;
    }
    const later = core.order.slice(i + 1).some((v) => core.acts[v] !== 'fold' && core.stacks[v] > 0);
    if (!later) {
      const maxOther = Math.max(
        0,
        ...activeUids(core)
          .filter((v) => v !== u)
          .map((v) => core.bets[v]),
      );
      if (maxOther <= core.bets[u]) {
        core.acts[u] = 'skip';
        i++;
        continue;
      }
    }
    return { actor: u, cursor: i };
  }
  return { actor: null, cursor: core.order.length };
}

export function applyAction(core: HandCore, uid: Uid, type: 'fold' | 'allin'): void {
  if (type === 'fold') {
    core.acts[uid] = 'fold';
    return;
  }
  core.bets[uid] += core.stacks[uid];
  core.stacks[uid] = 0;
  core.acts[uid] = 'allin';
}

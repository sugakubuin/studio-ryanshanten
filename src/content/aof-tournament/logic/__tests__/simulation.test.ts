import { describe, expect, it } from 'vitest';
import { makeDeck, shuffle } from '../cards';
import { activeUids, advance, applyAction, setupHand } from '../hand';
import { blindsForHand, defaultSettings } from '../blinds';
import { nextPositions, type Positions } from '../positions';
import { computePots } from '../pots';
import { rankEliminated } from '../ranking';
import { settleHand } from '../settle';

/** 乱数で何度もトーナメントを最後まで回し、総チップ保存・順位・終了を検証する。 */
function mulberry(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function playTournament(seed: number, n: number, mode: 'normal' | 'dynamic') {
  const rnd = mulberry(seed);
  const rng = (m: number) => Math.floor(rnd() * m);
  const settings = { ...defaultSettings(), mode };
  const stacks: Record<string, number> = {};
  const seats: Record<string, number> = {};
  const rank: Record<string, number | null> = {};
  for (let i = 0; i < n; i++) {
    stacks['P' + i] = 60000;
    seats['P' + i] = i;
    rank['P' + i] = null;
  }
  const total = 60000 * n;
  let prev: Positions | null = null;
  let hands = 0;
  while (Object.values(stacks).filter((v) => v > 0).length > 1) {
    hands++;
    expect(hands).toBeLessThan(2000);
    const alive = Object.keys(stacks).filter((u) => stacks[u] > 0);
    const pos = nextPositions(prev, alive.map((u) => seats[u]), n, rng);
    prev = pos;
    const b = blindsForHand(settings, hands * 20000, total, alive.length);
    const start: Record<string, number> = {};
    alive.forEach((u) => (start[u] = stacks[u]));
    const core = setupHand({
      players: alive.map((u) => ({ uid: u, seat: seats[u], stack: stacks[u] })),
      button: pos.button, sb: pos.sb, bb: pos.bb, sbAmt: b.sb, bbAmt: b.bb,
    });
    let cur = 0;
    for (;;) {
      const r = advance(core, cur);
      if (!r.actor) break;
      applyAction(core, r.actor, rnd() < 0.45 ? 'allin' : 'fold');
      cur = r.cursor + 1;
    }
    const active = activeUids(core);
    const calc = computePots(core.bets, active);
    const deck = shuffle(makeDeck(), rng);
    const holes: Record<string, string[]> = {};
    alive.forEach((u, i) => (holes[u] = [deck[2 * i], deck[2 * i + 1]]));
    const board = deck.slice(2 * alive.length, 2 * alive.length + 5);
    const s = settleHand({
      order: core.order, seats, seatCount: n, button: pos.button, active,
      showdown: active.length >= 2,
      pots: calc.pots.map((p) => ({ ...p, winners: [] })),
      refund: calc.refund, holes, board,
    });
    for (const u of alive) stacks[u] = core.stacks[u] + (s.won[u] ?? 0);
    const sum = Object.values(stacks).reduce((a, v) => a + v, 0);
    expect(sum).toBe(total);
    const elim = alive.filter((u) => stacks[u] === 0).map((u) => ({ uid: u, startStack: start[u] }));
    const ranks = rankEliminated(alive.length, elim);
    for (const [u, r] of Object.entries(ranks)) rank[u] = r;
  }
  return { hands, rank, stacks };
}

describe('random tournaments', () => {
  for (const mode of ['normal', 'dynamic'] as const) {
    for (const n of [2, 3, 4, 5, 6]) {
      it(`${mode} ${n} players conserves chips and finishes`, () => {
        for (let seed = 1; seed <= 40; seed++) {
          const r = playTournament(seed * 31 + n, n, mode);
          const winners = Object.keys(r.stacks).filter((u) => r.stacks[u] > 0);
          expect(winners.length).toBe(1);
          // 脱落者は全員順位を持ち、2位以下
          for (const u of Object.keys(r.rank)) if (!winners.includes(u)) expect(r.rank[u]).toBeGreaterThanOrEqual(2);
        }
      });
    }
  }
});

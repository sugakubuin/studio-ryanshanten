import { describe as suite, expect, it } from 'vitest';
import { evaluate, category, describe } from '../evaluate';
import { computePots, splitPot } from '../pots';
import { nextPositions } from '../positions';
import { rankEliminated } from '../ranking';
import { blindsForHand, dynamicSb, defaultSettings, levelIndex, validateSettings } from '../blinds';
import { bbText } from '../format';
import { advance, applyAction, setupHand } from '../hand';
import { analyzeRivers, myWinningRivers, needsSqueeze } from '../squeeze';
import { computeEquity } from '../equity';
import { makeDeck, shuffle } from '../cards';

const ev = (s: string) => evaluate(s.split(' '));

suite('evaluate', () => {
  it('ranks categories', () => {
    expect(category(ev('As Ks Qs Js Ts 2d 3c'))).toBe(9);
    expect(category(ev('As Ad Ac Ah 2d 3c 4c'))).toBe(8);
    expect(category(ev('As Ad Ac Kh Kd 3c 4c'))).toBe(7);
    expect(category(ev('As 9s 5s 3s 2s Kd Kc'))).toBe(6);
    expect(category(ev('9s 8d 7c 6h 5s 2d 2c'))).toBe(5);
    expect(category(ev('As Ad Ac Kh 9d 3c 4c'))).toBe(4);
    expect(category(ev('As Ad Kc Kh 9d 3c 4c'))).toBe(3);
    expect(category(ev('As Ad Qc Kh 9d 3c 4c'))).toBe(2);
    expect(category(ev('As Jd Qc Kh 9d 3c 4c'))).toBe(1);
  });
  it('wheel is the lowest straight', () => {
    const wheel = ev('As 2d 3c 4h 5s 9d Kc');
    const six = ev('2d 3c 4h 5s 6s 9d Kc');
    expect(category(wheel)).toBe(5);
    expect(six).toBeGreaterThan(wheel);
    expect(describe(wheel)).toContain('Five');
  });
  it('no wrap-around straight', () => {
    expect(category(ev('Qd Ks Ac 2h 3s 9d 8c'))).toBe(1);
  });
  it('wheel straight flush', () => {
    const s = ev('As 2s 3s 4s 5s Kd Kc');
    expect(category(s)).toBe(9);
    expect(describe(ev('As Ks Qs Js Ts 2d 3c'))).toBe('Royal Flush');
  });
  it('kickers & two trips full house', () => {
    expect(ev('As Ad Kc 9h 5d 3c 2c')).toBeGreaterThan(ev('As Ad Qc 9h 5d 3c 2c'));
    expect(category(ev('As Ad Ac Kh Kd Kc 2c'))).toBe(7);
    expect(ev('As Ad Ac Kh Kd Kc 2c')).toBeGreaterThan(ev('As Ad Ac Qh Qd 3c 2c'));
  });
  it('board plays: equal scores', () => {
    const board = 'As Ks Qs Js Ts';
    expect(ev(board + ' 2d 3c')).toBe(ev(board + ' 4d 5c'));
  });
});

suite('pots', () => {
  it('3-way all-in with refund (spec example)', () => {
    const r = computePots({ A: 10000, B: 30000, C: 50000 }, ['A', 'B', 'C']);
    expect(r.refund).toEqual({ uid: 'C', amount: 20000 });
    expect(r.pots).toEqual([
      { amount: 30000, eligible: ['A', 'B', 'C'] },
      { amount: 40000, eligible: ['B', 'C'] },
    ]);
  });
  it('refund counts folded bets as second', () => {
    const r = computePots({ A: 60000, B: 2000, C: 4000 }, ['A']);
    expect(r.refund).toEqual({ uid: 'A', amount: 56000 });
    expect(r.pots).toEqual([{ amount: 10000, eligible: ['A'] }]);
  });
  it('conserves chips', () => {
    const bets = { A: 5, B: 17, C: 17, D: 3 };
    const r = computePots(bets, ['B', 'C']);
    const total = r.pots.reduce((a, p) => a + p.amount, 0) + (r.refund?.amount ?? 0);
    expect(total).toBe(42);
  });
  it('splits remainder from button side', () => {
    const out = splitPot(100001, ['B', 'C', 'A'], ['A', 'B', 'C', 'D']);
    expect(out).toEqual({ A: 33334, B: 33334, C: 33333 });
  });
});

suite('positions', () => {
  it('rotates with dead button', () => {
    // seats 0..3 alive, prev: button 0, sb 1, bb 2
    const p = nextPositions({ button: 0, sb: 1, bb: 2 }, [0, 1, 2, 3], 4);
    expect(p).toEqual({ button: 1, sb: 2, bb: 3 });
  });
  it('SB seat vacated -> no SB payment', () => {
    const p = nextPositions({ button: 0, sb: 1, bb: 2 }, [0, 1, 3], 4);
    expect(p.bb).toBe(3);
    expect(p.sb).toBeNull();
    expect(p.button).toBe(1);
  });
  it('button seat vacated is fine', () => {
    const p = nextPositions({ button: 0, sb: 1, bb: 2 }, [1, 2, 3], 4);
    expect(p).toEqual({ button: 1, sb: 2, bb: 3 });
  });
  it('3 -> 2 players: BB moves on, other is button/SB', () => {
    const p = nextPositions({ button: 0, sb: 1, bb: 2 }, [0, 2], 3);
    // prev BB seat 2 -> next alive clockwise is 0
    expect(p.bb).toBe(0);
    expect(p.button).toBe(2);
    expect(p.sb).toBe(2);
  });
  it('heads-up alternates BB', () => {
    let p = nextPositions({ button: 1, sb: 1, bb: 0 }, [0, 1], 2);
    expect(p.bb).toBe(1);
    p = nextPositions(p, [0, 1], 2);
    expect(p.bb).toBe(0);
  });
});

suite('ranking', () => {
  it('orders by start stack, ties share', () => {
    expect(rankEliminated(4, [{ uid: 'A', startStack: 100 }, { uid: 'B', startStack: 50 }])).toEqual({ A: 3, B: 4 });
    expect(rankEliminated(4, [{ uid: 'A', startStack: 50 }, { uid: 'B', startStack: 50 }])).toEqual({ A: 4, B: 4 });
  });
});

suite('blinds', () => {
  it('dynamic table from spec', () => {
    const T = 360000;
    expect([6, 5, 4, 3, 2].map((N) => dynamicSb(T, 10, N))).toEqual([3000, 3600, 4500, 6000, 9000]);
  });
  it('normal levels follow elapsed time and stay on last', () => {
    const s = { ...defaultSettings(), mode: 'normal' as const };
    expect(levelIndex(0, 180, 12)).toBe(0);
    expect(levelIndex(180_000, 180, 12)).toBe(1);
    expect(levelIndex(9_999_999, 180, 12)).toBe(11);
    expect(blindsForHand(s, 0, 360000, 6)).toEqual({ sb: 2000, bb: 4000, level: 0 });
  });
  it('default is dynamic', () => {
    expect(defaultSettings().mode).toBe('dynamic');
  });
  it('validates', () => {
    const s = { ...defaultSettings(), mode: 'normal' as const };
    expect(validateSettings(s).errors).toEqual([]);
    expect(validateSettings({ ...s, levelSec: 10 }).errors.length).toBe(1);
    expect(validateSettings({ ...s, levels: [5000, 2000] }).warnings.length).toBe(1);
  });
});

suite('bbText', () => {
  it('rounds up to 1 decimal', () => {
    expect(bbText(56040, 4000)).toBe('14.1BB');
    expect(bbText(60000, 4000)).toBe('15.0BB');
  });
});

const mk = (stacks: number[], button: number, sb: number | null, bb: number, sbAmt = 2000, bbAmt = 4000) =>
  setupHand({
    players: stacks.map((stack, i) => ({ uid: 'P' + i, seat: i, stack })),
    button, sb, bb, sbAmt, bbAmt,
  });

suite('hand flow', () => {
  it('collects blinds and orders from left of BB', () => {
    const h = mk([60000, 60000, 60000, 60000], 0, 1, 2);
    expect(h.bets).toMatchObject({ P1: 2000, P2: 4000 });
    expect(h.order).toEqual(['P3', 'P0', 'P1', 'P2']);
  });
  it('short blinds go all-in; both all-in still plays on', () => {
    const h = mk([1000, 3000, 60000], 2, 0, 1);
    expect(h.stacks).toMatchObject({ P0: 0, P1: 0 });
    expect(h.bets).toMatchObject({ P0: 1000, P1: 3000 });
    expect(h.acts).toMatchObject({ P0: 'allin', P1: 'allin' });
    const a = advance(h, 0);
    expect(a.actor).toBe('P2');
  });
  it('BB is skipped when everyone folds to them', () => {
    const h = mk([60000, 60000, 60000], 0, 1, 2);
    let a = advance(h, 0);
    expect(a.actor).toBe('P0');
    applyAction(h, 'P0', 'fold');
    a = advance(h, a.cursor + 1);
    expect(a.actor).toBe('P1');
    applyAction(h, 'P1', 'fold');
    a = advance(h, a.cursor + 1);
    expect(a.actor).toBeNull();
  });
  it('last actor facing a shove must choose', () => {
    const h = mk([60000, 60000, 60000], 0, 1, 2);
    let a = advance(h, 0);
    applyAction(h, a.actor!, 'allin');
    a = advance(h, a.cursor + 1);
    expect(a.actor).toBe('P1');
    applyAction(h, 'P1', 'fold');
    a = advance(h, a.cursor + 1);
    expect(a.actor).toBe('P2');
  });
  it('heads-up: SB(button) acts first', () => {
    const h = mk([60000, 60000], 0, 0, 1);
    expect(advance(h, 0).actor).toBe('P0');
  });
});

suite('squeeze', () => {
  it('not needed when river cannot change the result', () => {
    const shown = { A: ['As', 'Ad'], B: ['2c', '7d'] };
    const board = ['Ah', 'Ac', 'Ks', '9d'];
    const o = analyzeRivers(shown, board, [{ eligible: ['A', 'B'] }]);
    expect(needsSqueeze(o)).toBe(false);
  });
  it('needed when the river decides', () => {
    const shown = { A: ['As', 'Ad'], B: ['Kc', 'Qd'] };
    const board = ['2h', '7c', 'Ks', '9d'];
    const o = analyzeRivers(shown, board, [{ eligible: ['A', 'B'] }]);
    expect(needsSqueeze(o)).toBe(true);
    const mine = myWinningRivers(o, [{ eligible: ['A', 'B'] }], 'B');
    expect(mine[0].win.length).toBeGreaterThan(0);
    expect(mine[0].win).toContain('Kh');
    expect(mine[0].win.length + mine[0].chop.length + mine[0].lose.length).toBe(o.length);
    expect(mine[0].lose).not.toContain('Kh');
  });
});

suite('equity', () => {
  it('AA vs KK preflop about 80%', () => {
    const e = computeEquity({ holes: [['As', 'Ad'], ['Ks', 'Kd']], board: [], samples: 20000 });
    expect(e[0]).toBeGreaterThan(0.77);
    expect(e[0]).toBeLessThan(0.84);
    expect(e[0] + e[1]).toBeCloseTo(1, 5);
  });
  it('exact enumeration on the flop', () => {
    const e = computeEquity({ holes: [['As', 'Ad'], ['Ks', 'Kd']], board: ['2c', '7h', '9d'] });
    expect(e[0] + e[1]).toBeCloseTo(1, 9);
    expect(e[0]).toBeGreaterThan(0.85);
  });
});

suite('deck', () => {
  it('shuffle keeps 52 unique cards', () => {
    const d = shuffle(makeDeck());
    expect(new Set(d).size).toBe(52);
  });
});

import { botDecision, handStrength } from '../bot';

suite('bot', () => {
  const mid = () => 0.5;
  it('強い手は押し、弱い手は深いスタックで降りる', () => {
    expect(botDecision(['As', 'Ah'], 30, mid)).toBe('allin');
    expect(botDecision(['7d', '2c'], 30, mid)).toBe('fold');
  });
  it('浅いスタックほど広く押す', () => {
    expect(botDecision(['9d', '4c'], 30, mid)).toBe('fold');
    expect(botDecision(['9d', '4c'], 2, mid)).toBe('allin');
  });
  it('レイトポジションほど広く押す', () => {
    const hand = ['9d', '5c']; // 強さ 0.30 前後
    expect(botDecision(hand, 30, mid, { behind: 5, allinsAhead: 0, risk: 30, pot: 1.5 })).toBe('fold');
    expect(botDecision(['Ks', '7h'], 30, mid, { behind: 5, allinsAhead: 0, risk: 30, pot: 1.5 })).toBe('fold');
    expect(botDecision(['Ks', '7h'], 30, mid, { behind: 0, allinsAhead: 0, risk: 30, pot: 1.5 })).toBe('allin');
  });
  it('先にオールインが入っていると絞る', () => {
    const open = { behind: 1, allinsAhead: 0, risk: 20, pot: 1.5 };
    const facing = { behind: 1, allinsAhead: 1, risk: 20, pot: 21.5 };
    expect(botDecision(['Ks', '9h'], 20, mid, open)).toBe('allin');
    expect(botDecision(['Ks', '9h'], 20, mid, facing)).toBe('fold');
    expect(botDecision(['As', 'Ah'], 20, mid, facing)).toBe('allin');
  });
  it('賭ける額が小さいと(ポットオッズが良いと)広く受ける', () => {
    const cheap = { behind: 0, allinsAhead: 1, risk: 1, pot: 21.5 };
    expect(botDecision(['Ks', '9h'], 20, mid, cheap)).toBe('allin');
  });
  it('複数のオールインには、さらに絞る', () => {
    const one = { behind: 0, allinsAhead: 1, risk: 10, pot: 30 };
    const two = { behind: 0, allinsAhead: 2, risk: 10, pot: 30 };
    expect(botDecision(['Jh', '8d'], 10, mid, one)).toBe('allin');
    expect(botDecision(['Jh', '8d'], 10, mid, two)).toBe('fold');
  });
  it('ペアは常にオフスートの同ランクより強い', () => {
    expect(handStrength(['6s', '6h'])).toBeGreaterThan(handStrength(['Ks', 'Qh']));
  });
});

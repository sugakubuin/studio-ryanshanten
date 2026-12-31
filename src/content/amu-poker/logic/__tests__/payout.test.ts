import { describe, expect, it } from 'vitest';
import { boardCountFor, distribute, settle } from '../payout';
import { pickBoard } from '../bot';

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
const first = () => 0;

describe('amu: boards', () => {
  it('3 人は 2 ボード、4〜6 人は 3 ボード', () => {
    expect(boardCountFor(3)).toBe(2);
    expect(boardCountFor(4)).toBe(3);
    expect(boardCountFor(6)).toBe(3);
  });
});

describe('amu: distribute (仕様 8.1)', () => {
  it('Choice された 2 ボードで 4 人が 4 人チョップ: 1500 点 → 380,380,370,370', () => {
    const r = distribute(1500, ['a', 'b', 'c', 'd'], first);
    expect(Object.values(r).sort((x, y) => y - x)).toEqual([380, 380, 370, 370]);
    expect(sum(r)).toBe(1500);
  });
  it('3 ボードで 3 人が 3 人チョップ: 1000 点 → 340,330,330', () => {
    const r = distribute(1000, ['a', 'b', 'c'], first);
    expect(Object.values(r).sort((x, y) => y - x)).toEqual([340, 330, 330]);
  });
  it('割り切れるときは均等', () => {
    expect(distribute(900, ['a', 'b'], first)).toEqual({ a: 450, b: 450 });
  });
  it('余りは別々の人に配られる', () => {
    for (let k = 0; k < 20; k++) {
      const r = distribute(1500, ['a', 'b', 'c', 'd'], (n) => Math.floor(Math.random() * n));
      expect(Object.values(r).filter((v) => v === 380).length).toBe(2);
    }
  });
});

// a: 7♠7♥ b: A♠K♦ c: 2♣3♣ d: 9♦9♣ e: Q♠J♠
const holes = { a: ['7s', '7h'], b: ['As', 'Kd'], c: ['2c', '3c'], d: ['9d', '9c'], e: ['Qs', 'Js'] };
const boards = [
  ['7d', '2h', '5s', '8c', 'Tc'], // 上: a がセット
  ['Ah', 'Kc', '4d', '6s', '3h'], // 中: b がツーペア
  ['9h', '9s', 'Ts', '2d', '4c'], // 下: d がクアッズ
];
const order = ['a', 'b', 'c', 'd', 'e'];

describe('amu: settle (仕様 9)', () => {
  it('2・2・1 人: 各ボードの勝者が 1000 点ずつ。下段の 1 人は戦わず獲得', () => {
    const choices = { a: 0, c: 0, b: 1, e: 1, d: 2 };
    const r = settle({ order, holes, boards, choices, pot: 3000 }, first);
    expect(r.payouts).toEqual({ a: 1000, b: 1000, c: 0, d: 1000, e: 0 });
    expect(r.results[2].winners).toEqual(['d']);
  });
  it('3・2・0 人: 上段と中段の勝者が各 1500 点', () => {
    const choices = { a: 0, b: 0, c: 0, d: 1, e: 1 };
    const r = settle({ order, holes, boards, choices, pot: 3000 }, first);
    expect(r.payouts.a).toBe(1500); // a のセットが勝つ
    expect(sum(r.payouts)).toBe(3000);
    expect(r.results[2].chosenBy).toEqual([]);
    expect(r.results[2].share).toBe(0);
  });
  it('全員が同じボード: 勝者が全額', () => {
    const choices = { a: 0, b: 0, c: 0, d: 0, e: 0 };
    const r = settle({ order, holes, boards, choices, pot: 3000 }, first);
    expect(sum(r.payouts)).toBe(3000);
    expect(r.payouts.a).toBe(3000);
  });
  it('同じ強さはチョップ', () => {
    const h = { a: ['As', '2d'], b: ['Ad', '2h'], c: ['Kc', 'Qc'] };
    const bd = [['Ks', 'Kd', 'Th', '4c', '5s'], ['2c', '3c', '7d', '8h', '9s']];
    // ボード 0: a,b ともに「K のペア + A キッカー」で同点、c は K のスリーカード
    const r = settle({ order: ['a', 'b', 'c'], holes: h, boards: bd, choices: { a: 1, b: 1, c: 0 }, pot: 1800 }, first);
    expect(r.payouts.c).toBe(900);
    expect(r.payouts.a + r.payouts.b).toBe(900);
  });
  it('合計は常にポットと一致する', () => {
    const rng = (n: number) => Math.floor(Math.random() * n);
    for (let k = 0; k < 100; k++) {
      const choices: Record<string, number> = {};
      for (const u of order) choices[u] = rng(3);
      const r = settle({ order, holes, boards, choices, pot: 3000 }, rng);
      expect(sum(r.payouts)).toBe(3000);
      for (const v of Object.values(r.payouts)) expect(v % 10).toBe(0);
    }
  });
});

describe('amu: bot', () => {
  it('強いボードを選ぶ', () => {
    const flops = [['2d', '5h', '9c'], ['7d', '7c', 'Ks'], ['3d', '8h', 'Tc']];
    const mid = (n: number) => (n === 10 ? 5 : 0);
    expect(pickBoard(['7s', '7h'], flops, mid)).toBe(1);
  });
});

describe('amu: squeeze(リバーでドローイングデッドか)', () => {
  it('どのリバーでも勝者が変わらなければ、スクイーズは要らない', async () => {
    const { analyzeBoardRivers } = await import('../squeeze');
    const { needsSqueeze } = await import('../../../aof-tournament/logic/squeeze');
    // A はクアッズ、B はハイカードだけ。ターンまでで決まっている
    const out = analyzeBoardRivers({ a: ['As', 'Ah'], b: ['2c', '3d'] }, ['Ad', 'Ac', '9h', '7s'], []);
    expect(needsSqueeze(out)).toBe(false);
  });

  it('リバー次第で勝者が変わるなら、スクイーズが要る', async () => {
    const { analyzeBoardRivers } = await import('../squeeze');
    const { needsSqueeze, myWinningRivers } = await import('../../../aof-tournament/logic/squeeze');
    // A はフラッシュドロー、B はペア。ハートが来れば A が勝つ
    const out = analyzeBoardRivers({ a: ['Ah', '2h'], b: ['Kd', 'Kc'] }, ['9h', '5h', 'Qs', 'Jd'], []);
    expect(needsSqueeze(out)).toBe(true);
    const mine = myWinningRivers(out, [{ eligible: ['a', 'b'] }], 'a')[0];
    expect(mine.win.length + mine.chop.length + mine.lose.length).toBe(out.length);
    // ハートはすべて A の勝ち(ほかにも A や 2 などでペアが勝ちになる)
    expect(out.filter((o) => o.card.endsWith('h')).every((o) => mine.win.includes(o.card))).toBe(true);
    expect(mine.lose.length).toBeGreaterThan(0);
  });

  it('見えているカード(他のボードや他人のハンド)はリバー候補から除く', async () => {
    const { analyzeBoardRivers } = await import('../squeeze');
    const out = analyzeBoardRivers({ a: ['Ah', '2h'], b: ['Kd', 'Kc'] }, ['9h', '5h', 'Qs', 'Jd'], ['3h', '4h']);
    const cards = out.map((o) => o.card);
    expect(cards).not.toContain('3h');
    expect(cards).not.toContain('Ah');
    expect(cards.length).toBe(52 - 4 - 4 - 2);
  });
});

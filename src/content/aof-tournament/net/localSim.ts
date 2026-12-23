import {
  ACTION_MS, DEAL_MS, SQUEEZE_HOLD_MS, FOLD_WIN_RESULT_MS, REVEAL_TO_FLOP_MS, RESULT_MS, SQUEEZE_MS, START_STACK, STREET_MS,
} from '../constants';
import { blindsForHand, defaultSettings } from '../logic/blinds';
import { makeDeck, shuffle } from '../logic/cards';
import { activeUids, advance, applyAction, setupHand, type HandCore } from '../logic/hand';
import { detectMoments, fxWaitMs } from '../logic/moments';
import { nextPositions } from '../logic/positions';
import { computePots } from '../logic/pots';
import { rankEliminated } from '../logic/ranking';
import { settleHand } from '../logic/settle';
import { analyzeRivers, needsSqueeze } from '../logic/squeeze';
import type { HandPub, HandRecord, PlayerPub, TableDoc, Uid } from '../types';

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const rand = (a: number, b: number) => a + Math.random() * (b - a);

/**
 * Firebase を一切使わない、ブラウザ内だけのデモ用ホスト。
 * 本物の HostEngine と同じ純ロジック(logic/*)を使い、ボットが相手をする。書き込み制限は消費しない。
 */
export class LocalSim {
  readonly me: Uid = 'me';
  /** 動作確認用: ?auto=1 のとき、自分の手番でも自動でオールインする */
  auto = false;
  /** 動作確認用: ?sq=1 のとき、必ずスクイーズを発生させる */
  forceSqueeze = false;
  private T: TableDoc;
  private snap: TableDoc;
  private subs = new Set<() => void>();
  private holes: Record<Uid, string[]> = {};
  private deck: string[] = [];
  private core!: HandCore;
  private cursor = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private bots: ReturnType<typeof setTimeout>[] = [];
  private stopped = false;
  private sqDone: Record<Uid, boolean> = {};
  records: HandRecord[] = [];
  myHoles: Record<string, string[]> = {};
  squeeze: { handNo: number; card: string } | null = null;

  constructor(botCount: number) {
    const uids = ['me', ...Array.from({ length: botCount }, (_, i) => `bot${i + 1}`)];
    const names: Record<Uid, string> = { me: 'You', bot1: 'Ace', bot2: 'Bluff', bot3: 'Chip', bot4: 'Dealer', bot5: 'Edge' };
    const order = shuffle(uids);
    const players: Record<Uid, PlayerPub> = {};
    order.forEach((u, seat) => {
      players[u] = { uid: u, name: names[u], seat, stack: START_STACK, rank: null, joinedAt: seat };
    });
    this.T = {
      hostId: 'me', gameId: 'demo', status: 'playing', settings: defaultSettings(), players, hand: null,
      clock: { elapsedMs: 0, since: Date.now() }, startPlayers: uids.length, totalChips: START_STACK * uids.length, handCount: 0,
    };
    this.snap = clone(this.T);
  }

  subscribe(fn: () => void): () => void {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  }
  getTable(): TableDoc {
    return this.snap;
  }
  start(): void {
    this.stopped = false;
    if (this.T.hand) {
      // StrictMode の再マウント: 止められた配札待ちタイマーを張り直す
      if (this.hand.stage === 'action' && !this.hand.actor) this.after(DEAL_MS, () => this.ask(0));
      return;
    }
    this.startHand();
  }
  stop(): void {
    this.stopped = true;
    this.clear();
  }

  private emit(): void {
    this.snap = clone(this.T);
    this.subs.forEach((f) => f());
  }
  private clear(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.bots.forEach(clearTimeout);
    this.bots = [];
  }
  private after(ms: number, fn: () => void): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => !this.stopped && fn(), ms);
  }
  private get hand(): HandPub {
    return this.T.hand!;
  }
  private sync(): void {
    for (const u of Object.keys(this.core.stacks)) this.T.players[u].stack = this.core.stacks[u];
    this.hand.bets = { ...this.core.bets };
    this.hand.acts = { ...this.core.acts };
  }

  private startHand(): void {
    const T = this.T;
    const alive = Object.values(T.players).filter((p) => p.stack > 0).sort((a, b) => a.seat - b.seat);
    const prev = T.hand ? { button: T.hand.button, sb: T.hand.sb, bb: T.hand.bb } : null;
    const pos = nextPositions(prev, alive.map((p) => p.seat), T.startPlayers);
    const elapsed = T.clock!.elapsedMs + (Date.now() - T.clock!.since);
    const b = blindsForHand(T.settings, elapsed, T.totalChips, alive.length);
    const no = ++T.handCount;
    const startStacks: Record<Uid, number> = {};
    alive.forEach((p) => (startStacks[p.uid] = p.stack));
    this.core = setupHand({
      players: alive.map((p) => ({ uid: p.uid, seat: p.seat, stack: p.stack })),
      button: pos.button, sb: pos.sb, bb: pos.bb, sbAmt: b.sb, bbAmt: b.bb,
    });
    this.deck = shuffle(makeDeck());
    this.holes = {};
    alive.forEach((p, i) => (this.holes[p.uid] = [this.deck[2 * i], this.deck[2 * i + 1]]));
    if (this.holes[this.me]) this.myHoles = { ...this.myHoles, [String(no)]: this.holes[this.me] };
    T.hand = {
      no, stage: 'action', button: pos.button, sb: pos.sb, bb: pos.bb, sbAmt: b.sb, bbAmt: b.bb, level: b.level,
      startStacks, order: this.core.order, turn: 0, actor: null, turnStart: null, deadline: null, quick: false,
      bets: {}, acts: {}, board: [], shown: {}, pots: [], refund: null, results: {}, squeeze: null, showdown: false,
      stageAt: Date.now(),
    };
    this.sync();
    this.emit();
    this.after(DEAL_MS, () => this.ask(0));
  }

  private ask(cursor: number): void {
    const h = this.hand;
    const r = advance(this.core, cursor);
    this.cursor = r.cursor;
    this.sync();
    if (!r.actor) {
      h.actor = null; h.deadline = null; h.turnStart = null;
      this.endAction();
      return;
    }
    const now = Date.now();
    h.turn += 1;
    h.actor = r.actor;
    h.turnStart = now;
    h.deadline = now + ACTION_MS;
    h.quick = false;
    this.emit();
    const turn = h.turn;
    if (r.actor === this.me && this.auto) this.bots.push(setTimeout(() => this.act(this.me, turn, 'allin'), 800));
    else if (r.actor === this.me) this.after(ACTION_MS, () => this.act(this.me, turn, 'fold'));
    else {
      const who = r.actor;
      this.bots.push(setTimeout(() => this.act(who, turn, Math.random() < 0.42 ? 'allin' : 'fold'), rand(700, 2200)));
    }
  }

  /** 人間の操作(UI から呼ぶ) */
  humanAction(handNo: number, turn: number, type: 'fold' | 'allin'): void {
    if (this.hand.no === handNo) this.act(this.me, turn, type);
  }

  private act(uid: Uid, turn: number, type: 'fold' | 'allin'): void {
    const h = this.hand;
    if (this.stopped || h.stage !== 'action' || h.turn !== turn || h.actor !== uid) return;
    this.clear();
    applyAction(this.core, uid, type);
    h.actor = null;
    this.sync();
    this.ask(this.cursor + 1);
  }

  private endAction(): void {
    const h = this.hand;
    const active = activeUids(this.core);
    const calc = computePots(this.core.bets, active);
    h.pots = calc.pots.map((p) => ({ amount: p.amount, eligible: p.eligible, winners: [] }));
    h.refund = calc.refund;
    h.showdown = active.length >= 2;
    h.stageAt = Date.now();
    if (!h.showdown) return this.finish();
    for (const u of active) h.shown[u] = this.holes[u];
    h.stage = 'reveal';
    this.emit();
    this.after(REVEAL_TO_FLOP_MS, () => this.street('flop'));
  }

  private board(n: number): string[] {
    const base = 2 * this.hand.order.length;
    return this.deck.slice(base, base + n);
  }

  private revealBoard(board: string[], street: string): number {
    const h = this.hand;
    const prevBoard = h.board;
    h.board = board;
    const items = detectMoments({ shown: h.shown, prevBoard, board });
    h.fx = items.length ? { id: `${h.no}-${street}`, at: Date.now(), items } : null;
    return fxWaitMs(items, STREET_MS);
  }

  private street(s: 'flop' | 'turn'): void {
    const h = this.hand;
    const wait = this.revealBoard(this.board(s === 'flop' ? 3 : 4), s);
    h.stage = s;
    h.stageAt = Date.now();
    this.emit();
    this.after(wait, () => (s === 'flop' ? this.street('turn') : this.afterTurn()));
  }

  private afterTurn(): void {
    const h = this.hand;
    if (this.forceSqueeze || needsSqueeze(analyzeRivers(h.shown, h.board, h.pots))) this.beginSqueeze();
    else this.river();
  }

  private beginSqueeze(): void {
    const h = this.hand;
    this.squeeze = { handNo: h.no, card: this.board(5)[4] };
    this.sqDone = {};
    h.stage = 'squeeze';
    h.stageAt = Date.now();
    h.squeeze = { deadline: Date.now() + SQUEEZE_MS, done: {} };
    this.emit();
    this.after(SQUEEZE_MS, () => this.river());
    for (const u of Object.keys(h.shown)) {
      if (u === this.me) continue;
      this.bots.push(setTimeout(() => this.markDone(u), rand(1000, 5000)));
    }
  }

  humanSqueezeDone(handNo: number): void {
    if (this.hand.no === handNo) this.markDone(this.me);
  }

  private markDone(u: Uid): void {
    const h = this.hand;
    if (this.stopped || h.stage !== 'squeeze' || !h.squeeze) return;
    this.sqDone[u] = true;
    h.squeeze.done = { ...this.sqDone };
    this.emit();
    if (Object.keys(h.shown).every((x) => this.sqDone[x])) this.after(SQUEEZE_HOLD_MS, () => this.river());
  }

  private river(): void {
    const h = this.hand;
    if (h.stage === 'river' || h.stage === 'result') return;
    this.clear();
    const wait = this.revealBoard(this.board(5), 'river');
    h.stage = 'river';
    h.stageAt = Date.now();
    this.emit();
    this.after(wait, () => this.finish());
  }

  private finish(): void {
    const T = this.T;
    const h = this.hand;
    const core = this.core;
    this.clear();
    const active = activeUids(core);
    const seats: Record<Uid, number> = {};
    const names: Record<Uid, string> = {};
    for (const u of h.order) { seats[u] = T.players[u].seat; names[u] = T.players[u].name; }
    const s = settleHand({
      order: h.order, seats, seatCount: T.startPlayers, button: h.button, active, showdown: h.showdown,
      pots: h.pots, refund: h.refund, holes: this.holes, board: h.board,
    });
    h.pots = s.pots;
    h.results = s.results;
    for (const [u, v] of Object.entries(s.won)) core.stacks[u] += v;
    this.sync();
    const elim = h.order.filter((u) => core.stacks[u] === 0).map((u) => ({ uid: u, startStack: h.startStacks[u] }));
    for (const [u, r] of Object.entries(rankEliminated(h.order.length, elim))) T.players[u].rank = r;
    const remaining = h.order.filter((u) => core.stacks[u] > 0);
    h.stage = 'result';
    h.actor = null;
    h.deadline = null;
    h.stageAt = Date.now();
    if (remaining.length <= 1) {
      if (remaining[0]) T.players[remaining[0]].rank = 1;
      T.status = 'finished';
    }
    this.records.unshift({
      gameId: T.gameId, no: h.no, sbAmt: h.sbAmt, bbAmt: h.bbAmt, startStacks: h.startStacks, acts: h.acts, bets: h.bets,
      board: h.board, shown: h.shown, pots: h.pots, refund: h.refund, results: h.results, names, button: h.button, seats,
    });
    this.emit();
    if (T.status === 'playing') this.after(h.showdown ? RESULT_MS : FOLD_WIN_RESULT_MS, () => this.startHand());
  }
}

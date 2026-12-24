import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { get, ref, remove } from 'firebase/database';
import {
  ACTION_MS,
  DEADLINE_GRACE_MS,
  DEAL_MS,
  FOLD_WIN_RESULT_MS,
  QUICK_FOLD_MS,
  REVEAL_TO_FLOP_MS,
  RESULT_MS,
  SQUEEZE_HOLD_MS,
  SQUEEZE_MS,
  STREET_MS,
} from '../constants';
import { blindsForHand } from '../logic/blinds';
import { botDecision, type BotContext } from '../logic/bot';
import { makeDeck, shuffle } from '../logic/cards';
import { activeUids, advance, applyAction, setupHand, type HandCore } from '../logic/hand';
import { nextPositions } from '../logic/positions';
import { detectMoments, fxWaitMs } from '../logic/moments';
import { computePots } from '../logic/pots';
import { settleHand } from '../logic/settle';
import { rankEliminated } from '../logic/ranking';
import { analyzeRivers, needsSqueeze } from '../logic/squeeze';
import { getFb, serverNow } from '../net/firebase';
import { watchPresence } from '../net/presence';
import type { HandPub, HandRecord, PlayerPub, TableDoc, Uid } from '../types';

interface ActionDoc {
  act?: { gameId: string; handNo: number; turn: number; type: 'fold' | 'allin' };
  actAt?: { toMillis(): number } | null;
  sq?: { gameId: string; handNo: number };
  show?: { gameId: string; handNo: number };
}

/** フォールドした bot がハンドを見せる確率 */
const BOT_SHOW_RATE = 0.3;

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/**
 * 仕様 7: 配札・勝敗判定・時間管理はホストの端末で行う。
 * すべての処理を 1 本のキューで直列化し、タイマー・スナップショット・切断検知の競合を避ける。
 */
export class HostEngine {
  private T: TableDoc | null = null;
  private running = false;
  private stopped = false;
  private deck: string[] = [];
  private holes: Record<Uid, string[]> = {};
  private core: HandCore | null = null;
  private cursor = 0;
  private online = new Set<Uid>();
  private presenceReady = false;
  private actions: Record<Uid, ActionDoc> = {};
  private timer: ReturnType<typeof setTimeout> | null = null;
  private botTimer: ReturnType<typeof setTimeout> | null = null;
  private queue: Promise<void> = Promise.resolve();
  private unsubs: Unsubscribe[] = [];

  constructor(private readonly key: string, private readonly hostUid: Uid) {}

  private get tRef() {
    return doc(getFb().db, 'tables', this.key);
  }

  start(): void {
    const { db } = getFb();
    let resolvePresence: () => void = () => {};
    const presenceFirst = new Promise<void>((r) => (resolvePresence = r));
    this.unsubs.push(
      watchPresence(this.key, (set) => {
        this.online = set;
        if (!this.presenceReady) {
          this.presenceReady = true;
          resolvePresence();
        }
        this.enqueue(() => this.onPresence());
      }),
    );
    this.unsubs.push(
      onSnapshot(collection(db, 'tables', this.key, 'actions'), (snap) => {
        const next: Record<Uid, ActionDoc> = {};
        snap.forEach((d) => {
          next[d.id] = d.data({ serverTimestamps: 'estimate' }) as ActionDoc;
        });
        this.actions = next;
        this.enqueue(() => this.onActions());
      }),
    );
    this.unsubs.push(
      onSnapshot(this.tRef, (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as TableDoc;
        if (this.running) return; // 進行中はホストのメモリが正
        if (data.status === 'playing') {
          this.T = data;
          this.running = true;
          this.enqueue(async () => {
            await presenceFirst;
            await this.resume();
          });
        } else {
          this.T = data;
        }
      }),
    );
  }

  stop(): void {
    this.stopped = true;
    this.clearTimer();
    if (this.botTimer) clearTimeout(this.botTimer);
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
  }

  // ---------- infrastructure ----------

  private enqueue(fn: () => Promise<void> | void): void {
    this.queue = this.queue
      .then(async () => {
        if (this.stopped) return;
        await fn();
      })
      .catch((e) => console.error('[AoF host]', e));
  }

  /** bot は常にオンライン扱い */
  private isOnline(uid: Uid): boolean {
    return !!this.T?.players[uid]?.isBot || this.online.has(uid);
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private after(ms: number, fn: () => Promise<void> | void): void {
    this.clearTimer();
    this.timer = setTimeout(() => this.enqueue(fn), Math.max(0, ms));
  }

  private async commit(extra: Record<string, unknown> = {}): Promise<void> {
    if (this.stopped) throw new Error('engine stopped');
    const T = this.T!;
    await updateDoc(this.tRef, {
      hand: clone(T.hand),
      players: clone(T.players),
      status: T.status,
      handCount: T.handCount,
      clock: T.clock,
      ...extra,
      updatedAt: serverTimestamp(),
    });
  }

  private get hand(): HandPub {
    return this.T!.hand!;
  }

  private syncCore(): void {
    const T = this.T!;
    const c = this.core!;
    const h = T.hand!;
    h.bets = { ...c.bets };
    h.acts = { ...c.acts };
    for (const u of Object.keys(c.stacks)) T.players[u].stack = c.stacks[u];
  }

  private coreFromHand(): HandCore {
    const T = this.T!;
    const h = T.hand!;
    const seats: Record<Uid, number> = {};
    const stacks: Record<Uid, number> = {};
    for (const u of h.order) {
      seats[u] = T.players[u].seat;
      stacks[u] = T.players[u].stack;
    }
    return { seats, stacks, bets: { ...h.bets }, acts: { ...h.acts }, order: h.order.slice() };
  }

  private elapsedNow(): number {
    const c = this.T!.clock;
    return c ? c.elapsedMs + (serverNow() - c.since) : 0;
  }

  // ---------- resume ----------

  private async resume(): Promise<void> {
    const { db, rtdb } = getFb();
    const T = this.T!;
    // ホスト切断中の経過時間はブラインドの時計に含めない
    try {
      const leftRef = ref(rtdb, `leftAt/${this.key}/${this.hostUid}`);
      const left = (await get(leftRef)).val();
      if (typeof left === 'number' && T.clock && left > T.clock.since) {
        const down = Math.max(0, serverNow() - left);
        T.clock = { elapsedMs: T.clock.elapsedMs, since: T.clock.since + down };
      }
      await remove(leftRef);
    } catch {
      /* 時計の補正は任意 */
    }

    if (!T.hand) {
      await this.startHand();
      return;
    }
    const h = T.hand;
    const deckSnap = await getDoc(doc(db, 'tables', this.key, 'private', 'deck'));
    const deckData = deckSnap.data() as { gameId: string; handNo: number; cards: string[] } | undefined;
    if (!deckData || deckData.gameId !== T.gameId || deckData.handNo !== h.no) {
      throw new Error('Deck mismatch; cannot resume');
    }
    this.deck = deckData.cards;
    const holeSnap = await getDocs(collection(db, 'tables', this.key, 'holeCards'));
    this.holes = {};
    holeSnap.forEach((d) => {
      const data = d.data() as { gameId?: string; hands?: Record<string, string[]> };
      if (data.gameId === T.gameId && data.hands?.[String(h.no)]) this.holes[d.id] = data.hands[String(h.no)];
    });
    this.core = this.coreFromHand();

    switch (h.stage) {
      case 'action':
        this.cursor = h.actor ? Math.max(0, h.order.indexOf(h.actor)) : 0;
        await this.askActor(this.cursor);
        break;
      case 'reveal':
        this.after(REVEAL_TO_FLOP_MS, () => this.showStreet('flop'));
        break;
      case 'flop':
        this.after(STREET_MS, () => this.showStreet('turn'));
        break;
      case 'turn':
        this.after(STREET_MS, () => this.afterTurn());
        break;
      case 'squeeze':
        await this.beginSqueeze();
        break;
      case 'river':
        this.after(STREET_MS, () => this.finishHand());
        break;
      case 'result':
        if (T.status === 'playing') this.after(RESULT_MS, () => this.startHand());
        break;
    }
  }

  // ---------- hand start ----------

  private async startHand(): Promise<void> {
    const { db } = getFb();
    const T = this.T!;
    const alive = Object.values(T.players)
      .filter((p) => p.stack > 0)
      .sort((a, b) => a.seat - b.seat);
    const prev = T.hand ? { button: T.hand.button, sb: T.hand.sb, bb: T.hand.bb } : null;
    const pos = nextPositions(prev, alive.map((p) => p.seat), T.startPlayers);
    const blinds = blindsForHand(T.settings, this.elapsedNow(), T.totalChips, alive.length);
    const no = T.handCount + 1;

    const startStacks: Record<Uid, number> = {};
    alive.forEach((p) => (startStacks[p.uid] = p.stack));
    const core = setupHand({
      players: alive.map((p) => ({ uid: p.uid, seat: p.seat, stack: p.stack })),
      button: pos.button,
      sb: pos.sb,
      bb: pos.bb,
      sbAmt: blinds.sb,
      bbAmt: blinds.bb,
    });

    // 配札(Fisher–Yates + crypto.getRandomValues)
    const deck = shuffle(makeDeck());
    const holes: Record<Uid, string[]> = {};
    alive.forEach((p, i) => (holes[p.uid] = [deck[2 * i], deck[2 * i + 1]]));
    this.deck = deck;
    this.holes = holes;
    this.core = core;

    // 先に山札と手札を書き、その後に公開状態を書く
    await setDoc(doc(db, 'tables', this.key, 'private', 'deck'), { gameId: T.gameId, handNo: no, cards: deck });
    await Promise.all(
      alive.map((p) =>
        setDoc(
          doc(db, 'tables', this.key, 'holeCards', p.uid),
          { gameId: T.gameId, hands: { [String(no)]: holes[p.uid] } },
          // 新しいゲームの 1 ハンド目は前ゲームの残骸ごと上書きする
          { merge: no !== 1 },
        ),
      ),
    );

    T.handCount = no;
    T.hand = {
      no,
      stage: 'action',
      button: pos.button,
      sb: pos.sb,
      bb: pos.bb,
      sbAmt: blinds.sb,
      bbAmt: blinds.bb,
      level: blinds.level,
      startStacks,
      order: core.order,
      turn: 0,
      actor: null,
      turnStart: null,
      deadline: null,
      quick: false,
      bets: { ...core.bets },
      acts: { ...core.acts },
      board: [],
      shown: {},
      foldShown: {},
      pots: [],
      refund: null,
      results: {},
      squeeze: null,
      showdown: false,
      stageAt: serverNow(),
    };
    this.syncCore();
    this.cursor = 0;
    await this.commit();
    this.after(DEAL_MS, () => this.askActor(0));
  }

  // ---------- action phase ----------

  private async askActor(cursor: number): Promise<void> {
    const T = this.T!;
    const core = this.core!;
    const h = this.hand;
    const r = advance(core, cursor);
    this.cursor = r.cursor;
    this.syncCore();
    if (!r.actor) {
      h.actor = null;
      h.deadline = null;
      h.turnStart = null;
      await this.endAction();
      return;
    }
    const uid = r.actor;
    const now = serverNow();
    const p = T.players[uid];
    let ms = ACTION_MS;
    let quick = false;
    if (!this.isOnline(uid)) {
      if (!p.discUsed) p.discUsed = true;
      else {
        ms = QUICK_FOLD_MS;
        quick = true;
      }
    }
    h.turn += 1;
    h.actor = uid;
    h.turnStart = now;
    h.deadline = now + ms;
    h.quick = quick;
    await this.commit();
    const turn = h.turn;
    this.after(ms + (quick ? 0 : DEADLINE_GRACE_MS), () => this.onTimeout(turn));
    if (p.isBot) this.scheduleBot(uid, turn);
    // 既に届いている操作があれば処理(切断前に送られたものなど)
    await this.onActions();
  }

  /** bot は 0.7〜2.2 秒考えてから押すか降りる。 */
  private scheduleBot(uid: Uid, turn: number): void {
    if (this.botTimer) clearTimeout(this.botTimer);
    const delay = 700 + Math.random() * 1500;
    this.botTimer = setTimeout(() => {
      this.enqueue(async () => {
        const h = this.T?.hand;
        if (!h || h.stage !== 'action' || h.actor !== uid || h.turn !== turn) return;
        const hole = this.holes[uid];
        const bb = h.bbAmt || 1;
        const stackBB = (this.T!.players[uid].stack + (this.core?.bets[uid] ?? 0)) / bb;
        await this.doAction(uid, hole ? botDecision(hole, stackBB, Math.random, this.botContext(uid)) : 'fold');
      });
    }, delay);
  }

  /** bot の判断材料(ポジション・先行オールイン・ポットオッズ)を集める。 */
  private botContext(uid: Uid): BotContext {
    const core = this.core!;
    const h = this.hand;
    const bb = h.bbAmt || 1;
    const idx = core.order.indexOf(uid);
    const myBet = core.bets[uid] ?? 0;
    const behind = core.order.slice(idx + 1).filter((v) => core.acts[v] === undefined && core.stacks[v] > 0).length;
    const ahead = core.order.filter((v) => v !== uid && core.acts[v] === 'allin' && core.bets[v] > myBet);
    const maxOpp = Math.max(0, ...ahead.map((v) => core.bets[v]));
    const total = core.stacks[uid] + myBet;
    const risk = ahead.length ? Math.max(0.01, Math.min(total, maxOpp) - myBet) : core.stacks[uid];
    const pot = Object.values(core.bets).reduce((a, b) => a + b, 0);
    return { behind, allinsAhead: ahead.length, risk: risk / bb, pot: pot / bb };
  }

  /** フォールドした bot は、30% の確率で、結果が出たあとにハンドを見せる。 */
  private scheduleBotShows(): void {
    const h = this.hand;
    const T = this.T!;
    const no = h.no;
    for (const u of h.order) {
      if (!T.players[u]?.isBot || h.acts[u] !== 'fold' || Math.random() >= BOT_SHOW_RATE) continue;
      const delay = 500 + Math.random() * 900;
      setTimeout(() => {
        this.enqueue(async () => {
          const cur = this.T?.hand;
          if (!cur || cur.no !== no || cur.stage !== 'result' || !this.holes[u]) return;
          (cur.foldShown ??= {})[u] = this.holes[u];
          await this.commit();
        });
      }, delay);
    }
  }

  private async onTimeout(turn: number): Promise<void> {
    const h = this.T?.hand;
    if (!h || h.stage !== 'action' || h.turn !== turn || !h.actor) return;
    await this.doAction(h.actor, 'fold');
  }

  private async doAction(uid: Uid, type: 'fold' | 'allin'): Promise<void> {
    const h = this.hand;
    if (h.actor !== uid) return;
    this.clearTimer();
    applyAction(this.core!, uid, type);
    h.actor = null;
    this.syncCore();
    await this.askActor(this.cursor + 1);
  }

  private async onActions(): Promise<void> {
    const T = this.T;
    if (!T || !T.hand || !this.running) return;
    const h = T.hand;
    if (h.stage === 'action' && h.actor && h.deadline) {
      const a = this.actions[h.actor]?.act;
      if (a && a.gameId === T.gameId && a.handNo === h.no && a.turn === h.turn) {
        const at = this.actions[h.actor]?.actAt?.toMillis?.() ?? serverNow();
        if (at <= h.deadline) await this.doAction(h.actor, a.type);
      }
    } else if (h.stage === 'squeeze') {
      await this.checkSqueeze();
    } else if (h.stage === 'result') {
      await this.revealFolded();
    }
  }

  /** 結果が出たあと、フォールドしたプレイヤーの「ハンドを見せる」希望を反映する。 */
  private async revealFolded(): Promise<void> {
    const { db } = getFb();
    const T = this.T!;
    const h = this.hand;
    const fs = (h.foldShown ??= {});
    let changed = false;
    for (const u of h.order) {
      const s = this.actions[u]?.show;
      if (!s || s.gameId !== T.gameId || s.handNo !== h.no) continue;
      if (h.acts[u] !== 'fold' || fs[u] || !this.holes[u]) continue;
      fs[u] = this.holes[u];
      changed = true;
    }
    if (!changed) return;
    await this.commit();
    // ハンド履歴にも、公開されたハンドを残す
    await setDoc(doc(db, 'tables', this.key, 'hands', String(h.no)), { shown: clone({ ...h.shown, ...fs }) }, { merge: true });
  }

  private async onPresence(): Promise<void> {
    const T = this.T;
    if (!T || !this.running || T.status !== 'playing' || !T.hand) return;
    let dirty = false;
    for (const p of Object.values(T.players)) {
      if (this.isOnline(p.uid) && p.discUsed) {
        p.discUsed = false;
        dirty = true;
      }
    }
    const h = T.hand;
    // 復帰した手番プレイヤーは、1秒の自動フォールドを解除して手番開始から10秒に延ばす
    if (h.stage === 'action' && h.actor && h.quick && this.isOnline(h.actor) && h.turnStart) {
      h.quick = false;
      h.deadline = h.turnStart + ACTION_MS;
      const turn = h.turn;
      this.after(h.deadline - serverNow() + DEADLINE_GRACE_MS, () => this.onTimeout(turn));
      dirty = true;
    }
    if (dirty) await this.commit();
    if (h.stage === 'squeeze') await this.checkSqueeze();
  }

  // ---------- end of action ----------

  private async endAction(): Promise<void> {
    const h = this.hand;
    const core = this.core!;
    const active = activeUids(core);
    const calc = computePots(core.bets, active);
    h.pots = calc.pots.map((p) => ({ amount: p.amount, eligible: p.eligible, winners: [] }));
    h.refund = calc.refund;
    h.showdown = active.length >= 2;
    h.stageAt = serverNow();
    if (!h.showdown) {
      await this.finishHand();
      return;
    }
    for (const u of active) h.shown[u] = this.holes[u];
    h.stage = 'reveal';
    await this.commit();
    this.after(REVEAL_TO_FLOP_MS, () => this.showStreet('flop'));
  }

  private boardCards(n: number): string[] {
    const base = 2 * this.hand.order.length;
    return this.deck.slice(base, base + n);
  }

  /** ボードを開き、ヒットの演出を判定する。次のボードまでの待機時間(ms)を返す。 */
  private revealBoard(board: string[], street: string): number {
    const h = this.hand;
    const prevBoard = h.board;
    h.board = board;
    const items = detectMoments({ shown: h.shown, prevBoard, board });
    h.fx = items.length ? { id: `${h.no}-${street}`, at: serverNow(), items } : null;
    return fxWaitMs(items, STREET_MS);
  }

  private async showStreet(street: 'flop' | 'turn'): Promise<void> {
    const h = this.hand;
    const wait = this.revealBoard(this.boardCards(street === 'flop' ? 3 : 4), street);
    h.stage = street;
    h.stageAt = serverNow();
    await this.commit();
    if (street === 'flop') this.after(wait, () => this.showStreet('turn'));
    else this.after(wait, () => this.afterTurn());
  }

  private async afterTurn(): Promise<void> {
    const h = this.hand;
    const outcomes = analyzeRivers(h.shown, h.board, h.pots);
    if (needsSqueeze(outcomes)) await this.beginSqueeze();
    else await this.showRiver();
  }

  // ---------- squeeze ----------

  private async beginSqueeze(): Promise<void> {
    const { db } = getFb();
    const T = this.T!;
    const h = this.hand;
    const river = this.boardCards(5)[4];
    await Promise.all(
      Object.keys(h.shown).map((u) =>
        setDoc(doc(db, 'tables', this.key, 'squeeze', u), { gameId: T.gameId, handNo: h.no, card: river }),
      ),
    );
    h.stage = 'squeeze';
    h.stageAt = serverNow();
    h.squeeze = { deadline: serverNow() + SQUEEZE_MS, done: {} };
    await this.commit();
    this.after(SQUEEZE_MS, () => this.showRiver());
    await this.checkSqueeze();
  }

  private async checkSqueeze(): Promise<void> {
    const T = this.T!;
    const h = this.hand;
    if (h.stage !== 'squeeze' || !h.squeeze) return;
    const done: Record<Uid, boolean> = {};
    for (const u of Object.keys(h.shown)) {
      const sq = this.actions[u]?.sq;
      if (T.players[u]?.isBot || (sq && sq.gameId === T.gameId && sq.handNo === h.no)) done[u] = true;
    }
    const changed = JSON.stringify(done) !== JSON.stringify(h.squeeze.done);
    if (changed) {
      h.squeeze.done = done;
      await this.commit();
    }
    // 全員が絞り終わるまで待つ。切断中のプレイヤーは待たない。
    const waiting = Object.keys(h.shown).filter((u) => !done[u] && this.isOnline(u));
    if (waiting.length === 0) this.after(SQUEEZE_HOLD_MS, () => this.showRiver());
  }

  private async showRiver(): Promise<void> {
    const h = this.hand;
    if (h.stage === 'river' || h.stage === 'result') return;
    this.clearTimer();
    const wait = this.revealBoard(this.boardCards(5), 'river');
    h.stage = 'river';
    h.stageAt = serverNow();
    await this.commit();
    this.after(wait, () => this.finishHand());
  }

  // ---------- result ----------

  private async finishHand(): Promise<void> {
    const { db } = getFb();
    const T = this.T!;
    const h = this.hand;
    const core = this.core!;
    this.clearTimer();
    const active = activeUids(core);
    const names: Record<Uid, string> = {};
    const seats: Record<Uid, number> = {};
    for (const u of h.order) {
      names[u] = T.players[u].name;
      seats[u] = T.players[u].seat;
    }
    const settled = settleHand({
      order: h.order,
      seats,
      seatCount: T.startPlayers,
      button: h.button,
      active,
      showdown: h.showdown,
      pots: h.pots,
      refund: h.refund,
      holes: this.holes,
      board: h.board,
    });
    h.pots = settled.pots;
    for (const [u, v] of Object.entries(settled.won)) core.stacks[u] += v;
    h.results = settled.results;
    this.syncCore();

    // 脱落と順位(仕様 4.10)
    const eliminated = h.order
      .filter((u) => core.stacks[u] === 0)
      .map((u) => ({ uid: u, startStack: h.startStacks[u] }));
    const ranks = rankEliminated(h.order.length, eliminated);
    for (const [u, r] of Object.entries(ranks)) T.players[u].rank = r;
    const remaining = h.order.filter((u) => core.stacks[u] > 0);

    h.stage = 'result';
    h.actor = null;
    h.deadline = null;
    h.stageAt = serverNow();

    let finished = false;
    if (remaining.length <= 1) {
      if (remaining[0]) T.players[remaining[0]].rank = 1;
      T.status = 'finished';
      finished = true;
    }

    const total = Object.values(T.players).reduce((a, p: PlayerPub) => a + p.stack, 0);
    if (total !== T.totalChips) console.error('[AoF host] chip total mismatch', total, T.totalChips);

    const record: HandRecord = {
      gameId: T.gameId,
      no: h.no,
      sbAmt: h.sbAmt,
      bbAmt: h.bbAmt,
      startStacks: h.startStacks,
      acts: h.acts,
      bets: h.bets,
      board: h.board,
      shown: h.shown,
      pots: h.pots,
      refund: h.refund,
      results: h.results,
      names,
      button: h.button,
      seats,
    };
    await this.commit();
    await setDoc(doc(db, 'tables', this.key, 'hands', String(h.no)), clone(record));
    this.scheduleBotShows();

    if (!finished) this.after(h.showdown ? RESULT_MS : FOLD_WIN_RESULT_MS, () => this.startHand());
    else this.running = false;
  }
}

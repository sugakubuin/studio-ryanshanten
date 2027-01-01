import { collection, doc, getDoc, onSnapshot, serverTimestamp, setDoc, updateDoc, type Unsubscribe } from 'firebase/firestore';
import { cryptoInt, makeDeck, shuffle } from '../../aof-tournament/logic/cards';
import { getFb, serverNow } from '../../aof-tournament/net/firebase';
import { watchPresence } from '../../aof-tournament/net/presence';
import {
  ANTE,
  CHOICE_MS,
  CONFIRM_HOLD_MS,
  MIN_PLAYERS,
  RESULT_MS,
  REVEAL_HOLD_MS,
  REVEAL_STEP_MS,
  FINISH_HOLD_MS,
  SCOOP_EXTRA_MS,
  STEP_MS,
  SQUEEZE_HOLD_MS,
  SQUEEZE_MS,
  STACK_CAP,
  TOPUP_BELOW,
  UNIT,
} from '../constants';
import { detectMoments, fxWaitMs } from '../../aof-tournament/logic/moments';
import { needsSqueeze } from '../../aof-tournament/logic/squeeze';
import { pickBoard } from '../logic/bot';
import { analyzeBoardRivers } from '../logic/squeeze';
import { boardCountFor, settle } from '../logic/payout';
import { packBoard, unpackBoard, type ActionDoc, type AmuHand, type AmuTable, type Uid } from '../types';

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/**
 * Amu Poker の進行役(ホストの端末で動く)。
 * 配札・Choice の確定・ランダム Choice・分配・端数・制限時間はすべてここで決める。
 * 他人の手札と Choice は、全員が確定するまで Firestore の公開ドキュメントに載せない。
 */
export class AmuHostEngine {
  private T: AmuTable | null = null;
  private running = false;
  private stopped = false;
  private holes: Record<Uid, string[]> = {};
  private fullBoards: string[][] = [];
  /** 確定した Choice(確定後は変更できない) */
  private locked: Record<Uid, number> = {};
  private actions: Record<Uid, ActionDoc> = {};
  private online = new Set<Uid>();
  private presenceReady = false;
  /** ハンド中に退出・キックされた参加者(ハンド終了まで持ち点の計算に残す) */
  private gone = new Set<Uid>();
  /** スクイーズの要否を判定したハンド番号 */
  private squeezeHandled = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private botTimers: ReturnType<typeof setTimeout>[] = [];
  private queue: Promise<void> = Promise.resolve();
  private unsubs: Unsubscribe[] = [];

  constructor(private readonly key: string) {}

  private get tRef() {
    return doc(getFb().db, 'tables', this.key);
  }
  private get hand(): AmuHand {
    return this.T!.hand!;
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
          next[d.id] = d.data() as ActionDoc;
        });
        this.actions = next;
        this.enqueue(() => this.onActions());
      }),
    );
    this.unsubs.push(
      onSnapshot(this.tRef, (snap) => {
        if (!snap.exists()) return;
        const data = snap.data() as AmuTable;
        if (!this.running) {
          this.T = data;
          if (data.phase !== 'lobby') {
            this.running = true;
            this.enqueue(async () => {
              await presenceFirst;
              await this.resume();
            });
          }
          return;
        }
        this.enqueue(() => this.syncPlayers(data));
      }),
    );
  }

  stop(): void {
    this.stopped = true;
    this.clearTimer();
    this.clearBots();
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
  }

  // ---------- infrastructure ----------

  private enqueue(fn: () => Promise<void> | void): void {
    this.queue = this.queue
      .then(async () => {
        if (!this.stopped) await fn();
      })
      .catch((e) => console.error('[Amu host]', e));
  }

  private after(ms: number, fn: () => Promise<void> | void): void {
    this.clearTimer();
    this.timer = setTimeout(() => this.enqueue(fn), Math.max(0, ms));
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private clearBots(): void {
    this.botTimers.forEach(clearTimeout);
    this.botTimers = [];
  }

  private isOnline(u: Uid): boolean {
    if (this.T?.players[u]?.isBot) return true;
    return this.presenceReady ? this.online.has(u) : true;
  }

  /** 公開状態を書き込む。players は持ち点の項目だけを書く(参加・退出と競合しないように)。 */
  private async commit(): Promise<void> {
    if (this.stopped) return;
    const T = this.T!;
    const upd: Record<string, unknown> = {
      hand: T.hand ? clone(T.hand) : null,
      phase: T.phase,
      handCount: T.handCount,
      updatedAt: serverTimestamp(),
    };
    for (const p of Object.values(T.players)) {
      if (this.gone.has(p.uid)) continue;
      upd[`players.${p.uid}.stack`] = p.stack;
      upd[`players.${p.uid}.added`] = p.added;
      upd[`players.${p.uid}.topSeq`] = p.topSeq ?? 0;
    }
    await updateDoc(this.tRef, upd as { [field: string]: never });
  }

  // ---------- players joining / leaving ----------

  private async syncPlayers(data: AmuTable): Promise<void> {
    const T = this.T!;
    const inHand = new Set(T.hand && T.hand.stage !== 'result' ? T.hand.order : []);
    for (const [u, p] of Object.entries(data.players)) {
      if (!T.players[u] && typeof p.name === 'string' && typeof p.stack === 'number') T.players[u] = clone(p);
    }
    for (const u of Object.keys(T.players)) {
      if (data.players[u]) continue;
      if (inHand.has(u)) this.gone.add(u);
      else delete T.players[u];
    }
    if (T.phase === 'paused') await this.tryStartHand();
  }

  private purgeGone(): void {
    for (const u of this.gone) delete this.T!.players[u];
    this.gone.clear();
  }

  // ---------- chip top-up (仕様 4.2) ----------

  /** 保留中のチップ追加を反映する。反映時点で持ち点が 5000 点を超えていたら取り消す。 */
  private applyTopups(): boolean {
    const T = this.T!;
    let changed = false;
    for (const p of Object.values(T.players)) {
      if (this.gone.has(p.uid)) continue;
      if (p.isBot) {
        if (p.stack <= TOPUP_BELOW) {
          const add = STACK_CAP - p.stack;
          p.stack += add;
          p.added += add;
          changed = true;
        }
        continue;
      }
      const req = this.actions[p.uid]?.topup;
      if (!req || req.gameId !== T.gameId || req.seq <= (p.topSeq ?? 0)) continue;
      p.topSeq = req.seq;
      changed = true;
      const ok =
        p.stack <= TOPUP_BELOW &&
        Number.isInteger(req.amount) &&
        req.amount > 0 &&
        req.amount % UNIT === 0 &&
        p.stack + req.amount <= STACK_CAP;
      if (ok) {
        p.stack += req.amount;
        p.added += req.amount;
      }
    }
    return changed;
  }

  // ---------- hand start ----------

  private participants(): Uid[] {
    const T = this.T!;
    return Object.values(T.players)
      .filter((p) => !this.gone.has(p.uid) && p.stack >= ANTE && this.isOnline(p.uid))
      .sort((a, b) => a.seat - b.seat)
      .map((p) => p.uid);
  }

  private async resume(): Promise<void> {
    const T = this.T!;
    const h = T.hand;
    if (!h) {
      await this.tryStartHand();
      return;
    }
    if (h.stage !== 'result') {
      const { db } = getFb();
      const snap = await getDoc(doc(db, 'tables', this.key, 'private', 'hand'));
      const d = snap.data() as { gameId: string; no: number; holes: Record<Uid, string[]>; boards: string[]; choices?: Record<Uid, number> } | undefined;
      if (!d || d.gameId !== T.gameId || d.no !== h.no) {
        // 再開に必要な情報がないので、このハンドは無効にしてアンティを返す
        for (const u of h.order) if (T.players[u]) T.players[u].stack += ANTE;
        T.hand = null;
        await this.commit();
        await this.tryStartHand();
        return;
      }
      this.holes = d.holes;
      this.fullBoards = d.boards.map(unpackBoard);
      this.locked = { ...(d.choices ?? {}) };
    }
    const elapsed = serverNow() - h.stageAt;
    switch (h.stage) {
      case 'choice':
        this.after((h.deadline ?? serverNow()) - serverNow() + 300, () => this.resolveChoices());
        this.scheduleBots();
        await this.onActions();
        break;
      case 'reveal':
        this.after(300, () => this.revealNext());
        break;
      case 'turn':
      case 'squeeze':
      case 'river':
        this.after(500, () => this.advanceStreet());
        break;
      case 'result':
        this.after(RESULT_MS + (h.scoop ? SCOOP_EXTRA_MS : 0) - elapsed, () => this.tryStartHand());
        break;
    }
  }

  private async tryStartHand(): Promise<void> {
    const T = this.T!;
    if (!this.running || T.phase === 'lobby') return;
    if (T.hand && T.hand.stage !== 'result') return;
    this.clearTimer();
    this.purgeGone();
    this.applyTopups();
    const parts = this.participants();
    if (parts.length < MIN_PLAYERS) {
      // 仕様 5.1: 2 人以下ならゲームを中断し、3 人以上になったら再開する
      T.phase = 'paused';
      T.hand = null;
      await this.commit();
      return;
    }
    await this.startHand(parts);
  }

  private async startHand(parts: Uid[]): Promise<void> {
    const { db } = getFb();
    const T = this.T!;
    const n = parts.length;
    const no = T.handCount + 1;
    const bc = boardCountFor(n);
    for (const u of parts) T.players[u].stack -= ANTE;

    const deck = shuffle(makeDeck());
    this.holes = {};
    parts.forEach((u, i) => (this.holes[u] = deck.slice(i * 2, i * 2 + 2)));
    const base = n * 2;
    this.fullBoards = Array.from({ length: bc }, (_, i) => deck.slice(base + i * 5, base + i * 5 + 5));
    this.locked = {};
    this.clearBots();

    const names: Record<Uid, string> = {};
    for (const u of parts) names[u] = T.players[u].name;
    const now = serverNow();
    T.handCount = no;
    T.phase = 'playing';
    T.hand = {
      no,
      stage: 'choice',
      order: parts,
      names,
      boardCount: bc,
      boards: this.fullBoards.map((b) => packBoard(b.slice(0, 3))),
      pot: ANTE * n,
      stageAt: now,
      deadline: now + CHOICE_MS,
      confirmed: {},
      auto: {},
    };

    await Promise.all([
      setDoc(doc(db, 'tables', this.key, 'private', 'hand'), { gameId: T.gameId, no, holes: this.holes, boards: this.fullBoards.map(packBoard) }),
      ...parts.map((u) =>
        setDoc(doc(db, 'tables', this.key, 'holeCards', u), { gameId: T.gameId, hands: { [String(no)]: this.holes[u] } }),
      ),
    ]);
    await this.commit();
    this.after(CHOICE_MS + 300, () => this.resolveChoices());
    this.scheduleBots();
  }

  // ---------- choice ----------

  private scheduleBots(): void {
    const T = this.T!;
    const h = this.hand;
    const no = h.no;
    for (const u of h.order) {
      if (!T.players[u]?.isBot || this.locked[u] !== undefined) continue;
      const delay = 1500 + Math.random() * 8000;
      this.botTimers.push(
        setTimeout(() => {
          this.enqueue(async () => {
            const cur = this.T?.hand;
            if (!cur || cur.no !== no || cur.stage !== 'choice' || this.locked[u] !== undefined) return;
            this.lockBot(u);
            await this.commit();
            await this.checkAllConfirmed();
          });
        }, delay),
      );
    }
  }

  private async onActions(): Promise<void> {
    const T = this.T;
    if (!T || !this.running) return;
    if (T.phase === 'paused') {
      if (this.applyTopups()) await this.commit();
      await this.tryStartHand();
      return;
    }
    const h = T.hand;
    if (h?.stage === 'squeeze') {
      await this.checkSqueeze();
      return;
    }
    if (!h || h.stage !== 'choice') return;
    let changed = false;
    for (const u of h.order) {
      if (this.locked[u] !== undefined) continue;
      const c = this.actions[u]?.choice;
      if (c && c.gameId === T.gameId && c.handNo === h.no && c.final && Number.isInteger(c.board) && c.board >= 0 && c.board < h.boardCount) {
        this.locked[u] = c.board;
        h.confirmed[u] = true;
        changed = true;
      }
    }
    if (changed) await this.commit();
    await this.checkAllConfirmed();
  }

  private async onPresence(): Promise<void> {
    const T = this.T;
    if (!T || !this.running) return;
    if (T.phase === 'paused') {
      await this.tryStartHand();
      return;
    }
    if (T.hand?.stage === 'choice') await this.checkAllConfirmed();
    else if (T.hand?.stage === 'squeeze') await this.checkSqueeze();
  }

  private lockBot(u: Uid): void {
    const h = this.hand;
    this.locked[u] = pickBoard(this.holes[u], this.fullBoards.map((b) => b.slice(0, 3)));
    h.confirmed[u] = true;
  }

  /**
   * 接続中の参加者が全員確定したら、制限時間を待たずに次へ進む。切断中の人は待たない。
   * 人間が全員確定したら、Bot は待たずに、その場で確定する。
   */
  private async checkAllConfirmed(): Promise<void> {
    const T = this.T;
    const h = T?.hand;
    if (!T || !h || h.stage !== 'choice') return;
    const humansWaiting = h.order.filter((u) => this.locked[u] === undefined && !T.players[u]?.isBot && this.isOnline(u));
    if (humansWaiting.length === 0) {
      const bots = h.order.filter((u) => this.locked[u] === undefined && T.players[u]?.isBot);
      if (bots.length > 0) {
        this.clearBots();
        bots.forEach((u) => this.lockBot(u));
        await this.commit();
      }
    }
    const waiting = h.order.filter((u) => this.locked[u] === undefined && this.isOnline(u));
    if (waiting.length === 0) this.after(CONFIRM_HOLD_MS, () => this.resolveChoices());
  }

  /** 全員の Choice を決めて公開する。確定していない人は、仮 Choice があればそれ、なければランダム。 */
  private async resolveChoices(): Promise<void> {
    const T = this.T!;
    const h = T.hand;
    if (!h || h.stage !== 'choice') return;
    this.clearTimer();
    this.clearBots();
    const auto: Record<Uid, boolean> = {};
    for (const u of h.order) {
      if (this.locked[u] !== undefined) continue;
      const d = this.actions[u]?.choice;
      const draftOk = d && d.gameId === T.gameId && d.handNo === h.no && Number.isInteger(d.board) && d.board >= 0 && d.board < h.boardCount;
      this.locked[u] = draftOk ? d.board : cryptoInt(h.boardCount);
      auto[u] = true;
    }
    // 再開に備えて、全員の Choice をホストだけが読める場所に残す
    await setDoc(doc(getFb().db, 'tables', this.key, 'private', 'hand'), { choices: this.locked }, { merge: true });
    h.choices = {};
    h.shown = {};
    h.revealDone = false;
    h.auto = auto;
    h.confirmed = Object.fromEntries(h.order.map((u) => [u, true]));
    h.stage = 'reveal';
    h.stageAt = serverNow();
    h.deadline = null;
    await this.commit();
    this.after(REVEAL_STEP_MS, () => this.revealNext());
  }

  /**
   * フロップで、ハンドと Choice を 1 人ずつ公開する。
   * その人のハンドで役ができていれば(ヒット)、公開した瞬間に、その人だけの演出を出す。
   */
  private async revealNext(): Promise<void> {
    const h = this.hand;
    if (h.stage !== 'reveal') return;
    const u = h.order.find((x) => !(h.shown ?? {})[x]);
    if (u !== undefined) {
      (h.shown ??= {})[u] = this.holes[u];
      (h.choices ??= {})[u] = this.locked[u];
      const flop = unpackBoard(h.boards[this.locked[u]] ?? '');
      const items = detectMoments({ shown: { [u]: this.holes[u] }, prevBoard: [], board: flop });
      h.fx = items.length ? { id: `${h.no}-flop-${u}`, at: serverNow(), items } : null;
      await this.commit();
      this.after(fxWaitMs(items, REVEAL_STEP_MS), () => this.revealNext());
      return;
    }
    // 全員の公開が終わった(勝率はここから表示する)
    h.revealDone = true;
    h.fx = null;
    await this.commit();
    this.after(REVEAL_HOLD_MS, () => this.advanceStreet());
  }

  // ---------- streets & result ----------

  /** board 番号のボードを選んだ人の、ヒット(役の成立)を判定する */
  private hitsOn(board: number, prev: string[], next: string[]) {
    const h = this.hand;
    const group = h.order.filter((u) => h.choices?.[u] === board);
    const shown = Object.fromEntries(group.map((u) => [u, this.holes[u]]));
    return detectMoments({ shown, prevBoard: prev, board: next });
  }

  /**
   * ターン → リバーの順に、ボードごとに 1 枚ずつ開く(上段ターン、中段ターン、下段ターン、上段リバー…)。
   * 開くたびにヒットの演出を判定し、演出があればそのぶん待つ。
   */
  private async advanceStreet(): Promise<void> {
    const h = this.hand;
    if (h.stage === 'result' || h.stage === 'choice') return;
    let target = 0;
    let idx = -1;
    outer: for (const t of [4, 5]) {
      for (let i = 0; i < this.fullBoards.length; i++) {
        if (unpackBoard(h.boards[i]).length < t) {
          target = t;
          idx = i;
          break outer;
        }
      }
    }
    if (idx < 0) {
      this.after(FINISH_HOLD_MS, () => this.finish());
      return;
    }
    // 全ボードのターンが開いたところで、リバー次第で勝者が変わるボードがあればスクイーズ
    if (target === 5 && this.squeezeHandled !== h.no && this.fullBoards.every((_, i) => unpackBoard(h.boards[i]).length === 4)) {
      this.squeezeHandled = h.no;
      if (await this.beginSqueeze()) return;
    }
    const prev = unpackBoard(h.boards[idx]);
    const next = this.fullBoards[idx].slice(0, target);
    h.boards[idx] = packBoard(next);
    h.stage = target === 4 ? 'turn' : 'river';
    h.focus = idx;
    h.stageAt = serverNow();
    const items = this.hitsOn(idx, prev, next);
    h.fx = items.length ? { id: `${h.no}-${target}-${idx}`, at: serverNow(), items } : null;
    await this.commit();
    this.after(fxWaitMs(items, STEP_MS), () => this.advanceStreet());
  }

  // ---------- squeeze ----------

  /**
   * ターンまでの公開情報で、リバー次第で勝者が変わるボード(2 人以上が選び、ドローイングデッドでない)を探す。
   * あれば、そのボードを選んだ人にリバーを配ってスクイーズを始める。始めたら true。
   */
  private async beginSqueeze(): Promise<boolean> {
    const { db } = getFb();
    const T = this.T!;
    const h = this.hand;
    const dead = [...h.order.flatMap((u) => this.holes[u] ?? []), ...h.boards.flatMap(unpackBoard)];
    const who: Record<Uid, number> = {};
    for (let i = 0; i < this.fullBoards.length; i++) {
      const group = h.order.filter((u) => h.choices?.[u] === i);
      if (group.length < 2) continue;
      const shown = Object.fromEntries(group.map((u) => [u, this.holes[u]]));
      if (!needsSqueeze(analyzeBoardRivers(shown, unpackBoard(h.boards[i]), dead))) continue;
      for (const u of group) if (T.players[u]) who[u] = i;
    }
    if (Object.keys(who).length === 0) return false;
    await Promise.all(
      Object.entries(who)
        .filter(([u]) => !T.players[u].isBot)
        .map(([u, b]) =>
          setDoc(doc(db, 'tables', this.key, 'squeeze', u), { gameId: T.gameId, handNo: h.no, card: this.fullBoards[b][4], board: b }),
        ),
    );
    h.stage = 'squeeze';
    h.stageAt = serverNow();
    h.focus = undefined;
    h.fx = null;
    h.squeeze = {
      deadline: serverNow() + SQUEEZE_MS,
      who,
      done: Object.fromEntries(Object.keys(who).filter((u) => T.players[u].isBot).map((u) => [u, true])),
    };
    await this.commit();
    this.after(SQUEEZE_MS, () => this.finishSqueeze());
    await this.checkSqueeze();
    return true;
  }

  private async checkSqueeze(): Promise<void> {
    const T = this.T!;
    const h = this.hand;
    if (h.stage !== 'squeeze' || !h.squeeze) return;
    const done: Record<Uid, boolean> = {};
    for (const u of Object.keys(h.squeeze.who)) {
      const sq = this.actions[u]?.sq;
      if (T.players[u]?.isBot || (sq && sq.gameId === T.gameId && sq.handNo === h.no)) done[u] = true;
    }
    if (JSON.stringify(done) !== JSON.stringify(h.squeeze.done)) {
      h.squeeze.done = done;
      await this.commit();
    }
    // 全員がめくりきるまで待つ。切断中の人は待たない。
    const waiting = Object.keys(h.squeeze.who).filter((u) => !done[u] && T.players[u] && this.isOnline(u));
    if (waiting.length === 0) this.after(SQUEEZE_HOLD_MS, () => this.finishSqueeze());
  }

  private async finishSqueeze(): Promise<void> {
    const h = this.hand;
    if (h.stage !== 'squeeze') return;
    this.clearTimer();
    h.squeeze = null;
    await this.advanceStreet();
  }

  private async finish(): Promise<void> {
    const T = this.T!;
    const h = this.hand;
    if (h.stage !== 'river') return;
    const s = settle({ order: h.order, holes: this.holes, boards: this.fullBoards, choices: h.choices!, pot: h.pot });
    for (const [u, v] of Object.entries(s.payouts)) if (T.players[u]) T.players[u].stack += v;
    h.results = s.results;
    h.payouts = s.payouts;
    // スクープ: ポット全体を 1 人で獲得した
    const scooper = Object.entries(s.payouts).find(([, v]) => v >= h.pot);
    h.scoop = scooper ? scooper[0] : null;
    h.fx = null;
    h.focus = undefined;
    h.stage = 'result';
    h.stageAt = serverNow();
    await this.commit();
    this.after(RESULT_MS + (h.scoop ? SCOOP_EXTRA_MS : 0), () => this.tryStartHand());
  }
}

import {
  deleteDoc,
  deleteField,
  doc,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { START_STACK, LIMITS, MAX_PLAYERS, MIN_PLAYERS, STALE_TABLE_MS } from '../constants';
import { defaultSettings, validateSettings } from '../logic/blinds';
import { shuffle } from '../logic/cards';
import type { BlindSettings, PlayerPub, TableDoc, Uid } from '../types';
import { getFb, serverNow } from './firebase';

export class JoinError extends Error {}

export const tableRef = (key: string) => doc(getFb().db, 'tables', key);

export function normalizeName(raw: string): string {
  return raw.trim();
}
export function nameError(raw: string): string | null {
  const n = normalizeName(raw);
  if (n.length < 1) return 'プレイヤーネームを入力してください';
  if (n.length > LIMITS.nameMax) return `プレイヤーネームは ${LIMITS.nameMax} 文字以内にしてください`;
  return null;
}
export function keyError(raw: string): string | null {
  return /^[1-9]\d{5}$/.test(raw) ? null : 'Table key は 6 桁の数字です';
}

function newGameId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function newPlayer(uid: Uid, name: string, seat: number): PlayerPub {
  return { uid, name, seat, stack: START_STACK, rank: null, joinedAt: Date.now() };
}

/** 仕様 2.1: 重複確認と作成を 1 つのトランザクションで行う。 */
export async function createTable(uid: Uid, rawName: string): Promise<string> {
  const { db } = getFb();
  const name = normalizeName(rawName);
  for (let attempt = 0; attempt < 30; attempt++) {
    const key = String(100000 + Math.floor(Math.random() * 900000));
    const ref = doc(db, 'tables', key);
    const ok = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) {
        const u = snap.data().updatedAt as Timestamp | undefined;
        const age = u ? Date.now() - u.toMillis() : Infinity;
        if (age < STALE_TABLE_MS) return false;
      }
      const table: Omit<TableDoc, 'updatedAt'> = {
        hostId: uid,
        gameId: newGameId(),
        status: 'waiting',
        settings: defaultSettings(),
        players: { [uid]: newPlayer(uid, name, 0) },
        hand: null,
        clock: null,
        startPlayers: 0,
        totalChips: 0,
        handCount: 0,
      };
      tx.set(ref, { ...table, updatedAt: serverTimestamp() });
      return true;
    });
    if (ok) return key;
  }
  throw new Error('Table key を確保できませんでした。もう一度お試しください');
}

/** 仕様 2.2: 参加。開始済みでも同じ ID なら復帰(書き込みなし)。 */
export async function joinTable(uid: Uid, key: string, rawName: string): Promise<void> {
  const { db } = getFb();
  const name = normalizeName(rawName);
  const ref = doc(db, 'tables', key);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new JoinError('Table が見つかりません');
    const t = snap.data() as TableDoc;
    if ((t as unknown as { game?: string }).game === 'amu') throw new JoinError('この Table は AoF Tournament のものではありません');
    if (t.players[uid]) {
      if (t.status === 'waiting' && t.players[uid].name !== name && uid !== t.hostId) {
        tx.update(ref, { [`players.${uid}.name`]: name, updatedAt: serverTimestamp() });
      }
      return;
    }
    if (t.status !== 'waiting') throw new JoinError('ゲームはすでに始まっています');
    if (Object.keys(t.players).length >= MAX_PLAYERS) throw new JoinError('Table は満員です');
    const seat = Object.keys(t.players).length;
    tx.update(ref, { [`players.${uid}`]: newPlayer(uid, name, seat), updatedAt: serverTimestamp() });
  });
}

export async function leaveTable(uid: Uid, key: string, isHost: boolean): Promise<void> {
  if (isHost) {
    await deleteDoc(tableRef(key));
    return;
  }
  await updateDoc(tableRef(key), { [`players.${uid}`]: deleteField(), updatedAt: serverTimestamp() });
}

/** ホストが参加者を外す(開始前のみ)。 */
export async function kickPlayer(key: string, uid: Uid): Promise<void> {
  await updateDoc(tableRef(key), { [`players.${uid}`]: deleteField(), updatedAt: serverTimestamp() });
}

const BOT_NAMES = ['Ace', 'Bluff', 'Chip', 'Dealer', 'Edge', 'Flush', 'Gamble', 'Hustle'];

/** ホストが bot を 1 人追加する(開始前のみ)。 */
export async function addBot(key: string): Promise<void> {
  const { db } = getFb();
  const ref = doc(db, 'tables', key);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('Table が見つかりません');
    const t = snap.data() as TableDoc;
    if (t.status !== 'waiting') return;
    const players = Object.values(t.players);
    if (players.length >= MAX_PLAYERS) throw new Error('Table は満員です');
    const used = new Set(players.map((p) => p.name));
    const base = BOT_NAMES.find((n) => !used.has(`Bot ${n}`)) ?? String(players.length);
    const uid = `bot_${Math.random().toString(36).slice(2, 10)}`;
    const bot: PlayerPub = { ...newPlayer(uid, `Bot ${base}`.slice(0, LIMITS.nameMax), players.length), isBot: true };
    tx.update(ref, { [`players.${uid}`]: bot, updatedAt: serverTimestamp() });
  });
}

export async function saveSettings(key: string, settings: BlindSettings): Promise<void> {
  if (validateSettings(settings).errors.length) return;
  await updateDoc(tableRef(key), { settings, updatedAt: serverTimestamp() });
}

/** 仕様 2.4: 座席をランダムに決め、全員 60000 点で開始する。 */
export async function startGame(key: string): Promise<void> {
  const { db } = getFb();
  const ref = doc(db, 'tables', key);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('Table が見つかりません');
    const t = snap.data() as TableDoc;
    if (t.status !== 'waiting') return;
    const uids = Object.keys(t.players);
    if (uids.length < MIN_PLAYERS) throw new Error('2 人以上必要です');
    if (validateSettings(t.settings).errors.length) throw new Error('先に Blinds の設定を直してください');
    const order = shuffle(uids);
    const players: Record<Uid, PlayerPub> = {};
    order.forEach((u, seat) => {
      players[u] = { ...t.players[u], seat, stack: START_STACK, rank: null, discUsed: false };
    });
    tx.update(ref, {
      players,
      status: 'playing',
      gameId: newGameId(),
      hand: null,
      handCount: 0,
      startPlayers: uids.length,
      totalChips: START_STACK * uids.length,
      clock: { elapsedMs: 0, since: serverNow() },
      updatedAt: serverTimestamp(),
    });
  });
}

/** 仕様 2.5: 再戦。ロビーに戻し、スタック・順位・ハンドを初期化する。 */
export async function rematch(key: string): Promise<void> {
  const { db } = getFb();
  const ref = doc(db, 'tables', key);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const t = snap.data() as TableDoc;
    if (t.status !== 'finished') return;
    const players: Record<Uid, PlayerPub> = {};
    Object.values(t.players).forEach((p, i) => {
      players[p.uid] = { ...p, seat: i, stack: START_STACK, rank: null, discUsed: false };
    });
    tx.update(ref, {
      players,
      status: 'waiting',
      gameId: newGameId(),
      hand: null,
      handCount: 0,
      clock: null,
      startPlayers: 0,
      totalChips: 0,
      updatedAt: serverTimestamp(),
    });
  });
}

export async function submitAction(
  key: string,
  uid: Uid,
  gameId: string,
  handNo: number,
  turn: number,
  type: 'fold' | 'allin',
): Promise<void> {
  const { db } = getFb();
  await setDoc(
    doc(db, 'tables', key, 'actions', uid),
    { act: { gameId, handNo, turn, type }, actAt: serverTimestamp() },
    { merge: true },
  );
}

/** フォールドしたハンドを、結果が出たあとにみんなへ公開したい、という合図。 */
export async function submitShowFold(key: string, uid: Uid, gameId: string, handNo: number): Promise<void> {
  const { db } = getFb();
  await setDoc(
    doc(db, 'tables', key, 'actions', uid),
    { show: { gameId, handNo }, showAt: serverTimestamp() },
    { merge: true },
  );
}

export async function submitSqueezeDone(key: string, uid: Uid, gameId: string, handNo: number): Promise<void> {
  const { db } = getFb();
  await setDoc(
    doc(db, 'tables', key, 'actions', uid),
    { sq: { gameId, handNo }, sqAt: serverTimestamp() },
    { merge: true },
  );
}

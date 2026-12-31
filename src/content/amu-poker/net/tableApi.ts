import { deleteDoc, deleteField, doc, runTransaction, serverTimestamp, setDoc, Timestamp, updateDoc } from 'firebase/firestore';
import { getFb } from '../../aof-tournament/net/firebase';
import { ANTE, MAX_PLAYERS, MIN_PLAYERS, NAME_MAX, STALE_TABLE_MS, START_STACK } from '../constants';
import type { AmuPlayer, AmuTable, Uid } from '../types';

export class JoinError extends Error {}

export const tableRef = (key: string) => doc(getFb().db, 'tables', key);

export const normalizeName = (raw: string) => raw.trim();
export function nameError(raw: string): string | null {
  const n = normalizeName(raw);
  if (n.length < 1) return 'プレイヤーネームを入力してください';
  if (n.length > NAME_MAX) return `プレイヤーネームは ${NAME_MAX} 文字以内にしてください`;
  return null;
}
export function keyError(raw: string): string | null {
  return /^[1-9]\d{5}$/.test(raw) ? null : 'Table key は 6 桁の数字です';
}

const newGameId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

function newPlayer(uid: Uid, name: string, seat: number): AmuPlayer {
  return { uid, name, seat, stack: START_STACK, added: 0, joinedAt: Date.now() };
}

/** 空いている席番号のうち、いちばん小さいもの */
function freeSeat(players: Record<Uid, AmuPlayer>): number {
  const used = new Set(Object.values(players).map((p) => p.seat));
  for (let i = 0; i < MAX_PLAYERS; i++) if (!used.has(i)) return i;
  return used.size;
}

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
      const table: Omit<AmuTable, 'updatedAt'> = {
        game: 'amu',
        hostId: uid,
        gameId: newGameId(),
        status: 'waiting',
        phase: 'lobby',
        players: { [uid]: newPlayer(uid, name, 0) },
        hand: null,
        handCount: 0,
      };
      tx.set(ref, { ...table, updatedAt: serverTimestamp() });
      return true;
    });
    if (ok) return key;
  }
  throw new Error('Table key を確保できませんでした。もう一度お試しください');
}

/** 参加。開始済みでも途中から入れる(次のハンドから参加)。同じ ID なら復帰。 */
export async function joinTable(uid: Uid, key: string, rawName: string): Promise<void> {
  const { db } = getFb();
  const name = normalizeName(rawName);
  const ref = doc(db, 'tables', key);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new JoinError('Table が見つかりません');
    const t = snap.data() as AmuTable;
    if (t.game !== 'amu') throw new JoinError('この Table は Amu Poker のものではありません');
    if (t.phase === 'closed') throw new JoinError('この Table は閉じられています');
    if (t.players[uid]) return;
    if (Object.keys(t.players).length >= MAX_PLAYERS) throw new JoinError('Table は満員です');
    tx.update(ref, { [`players.${uid}`]: newPlayer(uid, name, freeSeat(t.players)), updatedAt: serverTimestamp() });
  });
}

export async function leaveTable(uid: Uid, key: string, isHost: boolean): Promise<void> {
  if (isHost) {
    await deleteDoc(tableRef(key));
    return;
  }
  await updateDoc(tableRef(key), { [`players.${uid}`]: deleteField(), updatedAt: serverTimestamp() });
}

/** ゲーム中にホストがテーブルを閉じる。全員に最終結果(純増減の表)を見せるため、ドキュメントは消さずに閉じた状態にする。 */
export async function closeTable(key: string): Promise<void> {
  const { db } = getFb();
  const ref = doc(db, 'tables', key);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return;
    const t = snap.data() as AmuTable;
    const upd: Record<string, unknown> = { phase: 'closed', hand: null, updatedAt: serverTimestamp() };
    // 決着前のハンドは無効にして、アンティを返す(純増減がずれないように)
    if (t.hand && t.hand.stage !== 'result') {
      for (const u of t.hand.order) if (t.players[u]) upd[`players.${u}.stack`] = t.players[u].stack + ANTE;
    }
    tx.update(ref, upd as { [field: string]: never });
  });
}

/** 結果画面を閉じたホストが、テーブルを片づける */
export async function deleteTable(key: string): Promise<void> {
  await deleteDoc(tableRef(key));
}

export async function kickPlayer(key: string, uid: Uid): Promise<void> {
  await updateDoc(tableRef(key), { [`players.${uid}`]: deleteField(), updatedAt: serverTimestamp() });
}

const BOT_NAMES = ['Ace', 'Bluff', 'Chip', 'Dealer', 'Edge', 'Flush', 'Gamble', 'Hustle'];

export async function addBot(key: string): Promise<void> {
  const { db } = getFb();
  const ref = doc(db, 'tables', key);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('Table が見つかりません');
    const t = snap.data() as AmuTable;
    const players = Object.values(t.players);
    if (players.length >= MAX_PLAYERS) throw new Error('Table は満員です');
    const used = new Set(players.map((p) => p.name));
    const base = BOT_NAMES.find((n) => !used.has(`Bot ${n}`)) ?? String(players.length);
    const uid = `bot_${Math.random().toString(36).slice(2, 10)}`;
    const bot: AmuPlayer = { ...newPlayer(uid, `Bot ${base}`.slice(0, NAME_MAX), freeSeat(t.players)), isBot: true };
    tx.update(ref, { [`players.${uid}`]: bot, updatedAt: serverTimestamp() });
  });
}

export async function startGame(key: string): Promise<void> {
  const { db } = getFb();
  const ref = doc(db, 'tables', key);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('Table が見つかりません');
    const t = snap.data() as AmuTable;
    if (t.phase !== 'lobby') return;
    if (Object.keys(t.players).length < MIN_PLAYERS) throw new Error(`${MIN_PLAYERS} 人以上必要です`);
    tx.update(ref, { phase: 'playing', gameId: newGameId(), hand: null, handCount: 0, updatedAt: serverTimestamp() });
  });
}

/** Choice を送る。final=false は仮 Choice(何度でも変更できる)。 */
export async function submitChoice(key: string, uid: Uid, gameId: string, handNo: number, board: number, final: boolean): Promise<void> {
  const { db } = getFb();
  await setDoc(doc(db, 'tables', key, 'actions', uid), { choice: { gameId, handNo, board, final } }, { merge: true });
}

/** チップの追加を申請する。ハンド中ならハンド終了後に反映される。 */
export async function submitTopup(key: string, uid: Uid, gameId: string, amount: number): Promise<void> {
  const { db } = getFb();
  await setDoc(doc(db, 'tables', key, 'actions', uid), { topup: { gameId, amount, seq: Date.now() } }, { merge: true });
}

import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import type { HandRecord, TableDoc, Uid } from '../types';
import { getFb, serverNow } from './firebase';
import { watchPresence } from './presence';

export type TableState =
  | { kind: 'loading' }
  | { kind: 'missing' }
  | { kind: 'ready'; table: TableDoc };

export function useTable(key: string | null): TableState {
  const [state, setState] = useState<TableState>({ kind: 'loading' });
  useEffect(() => {
    if (!key) return;
    setState({ kind: 'loading' });
    return onSnapshot(
      doc(getFb().db, 'tables', key),
      (snap) => setState(snap.exists() ? { kind: 'ready', table: snap.data() as TableDoc } : { kind: 'missing' }),
      () => setState({ kind: 'missing' }),
    );
  }, [key]);
  return state;
}

export function usePresence(key: string | null): { online: Set<Uid>; ready: boolean } {
  const [state, setState] = useState<{ online: Set<Uid>; ready: boolean }>({ online: new Set(), ready: false });
  useEffect(() => {
    if (!key) return;
    return watchPresence(key, (online) => setState({ online, ready: true }));
  }, [key]);
  return state;
}

/** 自分のホールカード(ハンド番号 → カード)。 */
export function useMyHoles(key: string, uid: Uid, gameId: string): Record<string, string[]> {
  const [holes, setHoles] = useState<Record<string, string[]>>({});
  useEffect(() => {
    return onSnapshot(
      doc(getFb().db, 'tables', key, 'holeCards', uid),
      (snap) => {
        const d = snap.data() as { gameId?: string; hands?: Record<string, string[]> } | undefined;
        setHoles(d && d.gameId === gameId ? (d.hands ?? {}) : {});
      },
      () => setHoles({}),
    );
  }, [key, uid, gameId]);
  return holes;
}

export function useSqueezeCard(key: string, uid: Uid, gameId: string, handNo: number, enabled: boolean): string | null {
  const [card, setCard] = useState<string | null>(null);
  useEffect(() => {
    setCard(null);
    if (!enabled) return;
    return onSnapshot(
      doc(getFb().db, 'tables', key, 'squeeze', uid),
      (snap) => {
        const d = snap.data() as { gameId?: string; handNo?: number; card?: string } | undefined;
        setCard(d && d.gameId === gameId && d.handNo === handNo ? (d.card ?? null) : null);
      },
      () => setCard(null),
    );
  }, [key, uid, gameId, handNo, enabled]);
  return card;
}

export function useHandRecords(key: string, gameId: string, enabled: boolean): HandRecord[] {
  const [records, setRecords] = useState<HandRecord[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const q = query(collection(getFb().db, 'tables', key, 'hands'), orderBy('no', 'desc'));
    return onSnapshot(q, (snap) => {
      setRecords(snap.docs.map((d) => d.data() as HandRecord).filter((r) => r.gameId === gameId));
    });
  }, [key, gameId, enabled]);
  return records;
}

/** サーバー時刻ベースで一定間隔に再描画する。 */
export function useNow(intervalMs = 250): number {
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { getFb } from '../../aof-tournament/net/firebase';
import type { ActionDoc, AmuTable, Uid } from '../types';

export type TableState = { kind: 'loading' } | { kind: 'missing' } | { kind: 'ready'; table: AmuTable };

export function useTable(key: string | null): TableState {
  const [state, setState] = useState<TableState>({ kind: 'loading' });
  useEffect(() => {
    if (!key) return;
    setState({ kind: 'loading' });
    return onSnapshot(
      doc(getFb().db, 'tables', key),
      (snap) => {
        if (!snap.exists()) return setState({ kind: 'missing' });
        const t = snap.data() as AmuTable;
        // 別のゲームの Table key だった場合は、入れない
        setState(t.game === 'amu' ? { kind: 'ready', table: t } : { kind: 'missing' });
      },
      () => setState({ kind: 'missing' }),
    );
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

/** 自分が送った Choice・チップ追加申請(本人とホストだけが読める)。 */
export function useMyAction(key: string, uid: Uid): ActionDoc {
  const [a, setA] = useState<ActionDoc>({});
  useEffect(() => {
    return onSnapshot(
      doc(getFb().db, 'tables', key, 'actions', uid),
      (snap) => setA((snap.data() as ActionDoc | undefined) ?? {}),
      () => setA({}),
    );
  }, [key, uid]);
  return a;
}

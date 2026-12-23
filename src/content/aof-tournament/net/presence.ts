import { onDisconnect, onValue, push, ref, remove, serverTimestamp, set } from 'firebase/database';
import { getFb } from './firebase';
import type { Uid } from '../types';

/**
 * 仕様 6.3: .info/connected が true になるたびに、onDisconnect を先に登録してから接続を書き込む。
 * leftAt はホスト復帰時にブラインドの時計から切断時間を差し引くために使う。
 */
export function startPresence(key: string, uid: Uid): () => void {
  const { rtdb } = getFb();
  const connectedRef = ref(rtdb, '.info/connected');
  let current: ReturnType<typeof push> | null = null;
  let stopped = false;

  const unsub = onValue(connectedRef, async (snap) => {
    if (snap.val() !== true || stopped) return;
    const conRef = push(ref(rtdb, `presence/${key}/${uid}`));
    current = conRef;
    await onDisconnect(conRef).remove();
    await onDisconnect(ref(rtdb, `leftAt/${key}/${uid}`)).set(serverTimestamp());
    if (stopped) return;
    await set(conRef, true);
  });

  return () => {
    stopped = true;
    unsub();
    if (current) void remove(current);
  };
}

export function watchPresence(key: string, cb: (online: Set<Uid>) => void): () => void {
  const { rtdb } = getFb();
  return onValue(ref(rtdb, `presence/${key}`), (snap) => {
    const out = new Set<Uid>();
    const v = snap.val() as Record<string, Record<string, unknown>> | null;
    if (v) for (const [uid, conns] of Object.entries(v)) if (conns && Object.keys(conns).length > 0) out.add(uid);
    cb(out);
  });
}

import { useCallback, useEffect, useState } from 'react';
import { HostEngine } from './engine/hostEngine';
import { ensureAuth, isFirebaseConfigured } from './net/firebase';
import { usePresence, useTable } from './net/hooks';
import { startPresence } from './net/presence';
import { Game } from './ui/Game';
import { Home } from './ui/Home';
import { Lobby } from './ui/Lobby';
import { Result } from './ui/Result';
import './ui/aof.css';

const KEY_STORE = 'aof.activeKey';
const readKey = () => {
  try {
    return sessionStorage.getItem(KEY_STORE);
  } catch {
    return null;
  }
};

function HostRunner({ tableKey, uid }: { tableKey: string; uid: string }) {
  useEffect(() => {
    const engine = new HostEngine(tableKey, uid);
    engine.start();
    return () => engine.stop();
  }, [tableKey, uid]);
  return null;
}

function TableView({ tableKey, uid, onExit }: { tableKey: string; uid: string; onExit: (msg?: string) => void }) {
  const state = useTable(tableKey);
  const { online, ready } = usePresence(tableKey);
  const [showResult, setShowResult] = useState(false);

  useEffect(() => startPresence(tableKey, uid), [tableKey, uid]);

  const status = state.kind === 'ready' ? state.table.status : null;
  useEffect(() => {
    if (status !== 'finished') {
      setShowResult(false);
      return;
    }
    const t = setTimeout(() => setShowResult(true), 5500);
    return () => clearTimeout(t);
  }, [status]);

  useEffect(() => {
    if (state.kind === 'missing') onExit('Table closed');
    else if (state.kind === 'ready' && !state.table.players[uid]) onExit('You are no longer at that table');
  }, [state, uid, onExit]);

  if (state.kind !== 'ready') return <div className="aof-loading">Connecting…</div>;
  const table = state.table;
  if (!table.players[uid]) return <div className="aof-loading">Connecting…</div>;

  return (
    <>
      {table.hostId === uid ? <HostRunner tableKey={tableKey} uid={uid} /> : null}
      {table.status === 'waiting' ? (
        <Lobby tableKey={tableKey} uid={uid} table={table} online={online} onLeft={() => onExit()} />
      ) : table.status === 'finished' && showResult ? (
        <Result tableKey={tableKey} uid={uid} table={table} onHome={() => onExit()} />
      ) : (
        <Game tableKey={tableKey} uid={uid} table={table} online={online} presenceReady={ready} />
      )}
    </>
  );
}

function SetupNotice() {
  return (
    <div className="aof-home">
      <h3>Firebase is not configured</h3>
      <p className="aof-note">
        Set the <code>VITE_FIREBASE_*</code> environment variables and rebuild. See{' '}
        <code>references/AoF_Firebaseセットアップ手順.md</code>.
      </p>
    </div>
  );
}

export default function AofTournament() {
  const [uid, setUid] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [key, setKeyState] = useState<string | null>(readKey);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    ensureAuth().then(setUid, (e: unknown) =>
      setAuthError(e instanceof Error ? e.message : 'Sign-in failed. Is Anonymous auth enabled?'),
    );
  }, []);

  const setKey = useCallback((k: string | null) => {
    setKeyState(k);
    try {
      if (k) sessionStorage.setItem(KEY_STORE, k);
      else sessionStorage.removeItem(KEY_STORE);
    } catch {
      /* ignore */
    }
  }, []);

  const exit = useCallback(
    (msg?: string) => {
      setNotice(msg ?? null);
      setKey(null);
    },
    [setKey],
  );

  let body;
  if (!isFirebaseConfigured) body = <SetupNotice />;
  else if (authError) body = <p className="aof-error">{authError}</p>;
  else if (!uid) body = <div className="aof-loading">Signing in…</div>;
  else if (key) body = <TableView tableKey={key} uid={uid} onExit={exit} />;
  else body = <Home uid={uid} notice={notice} onEnter={(k) => { setNotice(null); setKey(k); }} />;

  return <div className="aof-root">{body}</div>;
}

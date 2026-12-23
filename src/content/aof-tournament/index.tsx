import { useCallback, useEffect, useState } from 'react';
import { HostEngine } from './engine/hostEngine';
import { ensureAuth, isFirebaseConfigured } from './net/firebase';
import { usePresence, useTable } from './net/hooks';
import { startPresence } from './net/presence';
import { Game } from './ui/Game';
import { Demo } from './ui/Demo';
import { FlowDemo, ResultDemo } from './ui/FlowDemo';
import { FxGallery } from './ui/FxGallery';
import { demoFromUrl, type DemoScreen } from './ui/demoTypes';
import { DemoLauncher, Home } from './ui/Home';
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
    if (state.kind === 'missing') onExit('Table が閉じられました');
    else if (state.kind === 'ready' && !state.table.players[uid]) onExit('Table から外れました');
  }, [state, uid, onExit]);

  if (state.kind !== 'ready') return <div className="aof-loading">接続中…</div>;
  const table = state.table;
  if (!table.players[uid]) return <div className="aof-loading">接続中…</div>;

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

function SetupNotice({ onOpen }: { onOpen: (s: DemoScreen) => void }) {
  return (
    <div className="aof-home">
      <h3>Firebase が未設定です</h3>
      <p className="aof-note">
        環境変数 <code>VITE_FIREBASE_*</code> を設定して再ビルドしてください。手順は{' '}
        <code>references/AoF_Firebaseセットアップ手順.md</code> を参照。
      </p>
      <DemoLauncher onOpen={onOpen} />
    </div>
  );
}

export default function AofTournament() {
  const [uid, setUid] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [key, setKeyState] = useState<string | null>(readKey);
  const [notice, setNotice] = useState<string | null>(null);
  const [demo, setDemo] = useState<DemoScreen | null>(demoFromUrl);

  useEffect(() => {
    if (!isFirebaseConfigured) return;
    ensureAuth().then(setUid, (e: unknown) =>
      setAuthError(e instanceof Error ? e.message : 'サインインに失敗しました。匿名認証が有効か確認してください'),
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
  const closeDemo = () => setDemo(null);
  if (demo?.t === 'gallery') body = <FxGallery onExit={closeDemo} />;
  else if (demo?.t === 'game') body = <Demo bots={demo.bots} onExit={closeDemo} />;
  else if (demo?.t === 'flow') body = <FlowDemo role={demo.role} onExit={closeDemo} onPlay={(bots) => setDemo({ t: 'game', bots })} />;
  else if (demo?.t === 'result') body = <ResultDemo onExit={closeDemo} />;
  else if (!isFirebaseConfigured) body = <SetupNotice onOpen={setDemo} />;
  else if (authError) body = <p className="aof-error">{authError}</p>;
  else if (!uid) body = <div className="aof-loading">サインイン中…</div>;
  else if (key) body = <TableView tableKey={key} uid={uid} onExit={exit} />;
  else body = <Home uid={uid} notice={notice} onEnter={(k) => { setNotice(null); setKey(k); }} onOpen={setDemo} />;

  return <div className="aof-root">{body}</div>;
}

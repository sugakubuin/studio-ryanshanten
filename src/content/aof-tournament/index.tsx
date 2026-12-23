import { useCallback, useEffect, useRef, useState } from 'react';
import { HostEngine } from './engine/hostEngine';
import { ensureAuth, isFirebaseConfigured } from './net/firebase';
import { usePresence, useTable } from './net/hooks';
import { startPresence } from './net/presence';
import { Game } from './ui/Game';
import { Home } from './ui/Home';
import { ExitNoticeDialog, type ExitReason } from './ui/ExitNotice';
import { Lobby } from './ui/Lobby';
import { Result } from './ui/Result';
import { sfx, unlockAudio } from './ui/sfx';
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

function TableView({ tableKey, uid, onExit }: { tableKey: string; uid: string; onExit: (reason?: ExitReason) => void }) {
  const state = useTable(tableKey);
  const { online, ready } = usePresence(tableKey);
  const [showResult, setShowResult] = useState(false);
  /** 自分から抜けたときは、「外された」「閉じられた」の通知を出さない */
  const leaving = useRef(false);
  /** このテーブルに自分が載っているのを確認できたか。入る前の古いキャッシュを「外された」と誤判定しない */
  const seen = useRef(false);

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
    if (leaving.current) return;
    if (state.kind === 'ready' && state.table.players[uid]) {
      seen.current = true;
      return;
    }
    if (state.kind === 'missing') {
      onExit(seen.current ? 'closed' : undefined);
      return;
    }
    if (state.kind !== 'ready') return;
    if (seen.current) {
      onExit('kicked');
      return;
    }
    // 参加直後は、参加前の古い状態(キャッシュ)が先に届くことがある。少し待っても載っていなければ戻る
    const t = setTimeout(() => onExit(), 6000);
    return () => clearTimeout(t);
  }, [state, uid, onExit]);

  if (state.kind !== 'ready') return <div className="aof-loading">接続中…</div>;
  const table = state.table;
  if (!table.players[uid]) return <div className="aof-loading">接続中…</div>;

  return (
    <>
      {table.hostId === uid ? <HostRunner tableKey={tableKey} uid={uid} /> : null}
      {table.status === 'waiting' ? (
        <Lobby tableKey={tableKey} uid={uid} table={table} online={online} onLeft={() => onExit()} onLeaving={() => (leaving.current = true)} />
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
      <h3>Firebase が未設定です</h3>
      <p className="aof-note">
        環境変数 <code>VITE_FIREBASE_*</code> を設定して再ビルドしてください。手順は{' '}
        <code>references/AoF_Firebaseセットアップ手順.md</code> を参照。
      </p>
    </div>
  );
}

export default function AofTournament() {
  const [uid, setUid] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [key, setKeyState] = useState<string | null>(readKey);
  const [notice, setNotice] = useState<ExitReason | null>(null);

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
    (reason?: ExitReason) => {
      setNotice(reason ?? null);
      setKey(null);
    },
    [setKey],
  );

  let body;
  if (!isFirebaseConfigured) body = <SetupNotice />;
  else if (authError) body = <p className="aof-error">{authError}</p>;
  else if (!uid) body = <div className="aof-loading">サインイン中…</div>;
  else if (key) body = <TableView tableKey={key} uid={uid} onExit={exit} />;
  else body = <Home uid={uid} onEnter={(k) => { setNotice(null); setKey(k); }} />;

  // どのボタンでも押したときにクリック音を鳴らす(FOLD / ALL-IN は専用の音があるので除く)
  const clickSound = (e: React.MouseEvent) => {
    const btn = (e.target as HTMLElement).closest('button');
    if (!btn || btn.disabled || btn.closest('[data-nosound]')) return;
    unlockAudio();
    sfx.click();
  };

  return (
    <div className="aof-root" onClickCapture={clickSound}>
      {body}
      {notice && !key ? <ExitNoticeDialog reason={notice} onClose={() => setNotice(null)} /> : null}
    </div>
  );
}

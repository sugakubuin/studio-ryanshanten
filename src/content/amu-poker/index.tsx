import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ensureAuth, isFirebaseConfigured } from '../aof-tournament/net/firebase';
import { usePresence } from '../aof-tournament/net/hooks';
import { startPresence } from '../aof-tournament/net/presence';
import { ExitNoticeDialog, type ExitReason } from '../aof-tournament/ui/ExitNotice';
import { sfx, unlockAudio } from '../aof-tournament/ui/sfx';
import '../aof-tournament/ui/aof.css';
import { AmuHostEngine } from './engine/hostEngine';
import { useTable } from './net/hooks';
import { deleteTable } from './net/tableApi';
import type { AmuTable } from './types';
import { Closed } from './ui/Closed';
import { Game } from './ui/Game';
import { Home } from './ui/Home';
import { LeaveBar } from './ui/LeaveBar';
import { Lobby } from './ui/Lobby';
import './ui/amu.css';

const KEY_STORE = 'amu.activeKey';
const readKey = () => {
  try {
    return sessionStorage.getItem(KEY_STORE);
  } catch {
    return null;
  }
};

function HostRunner({ tableKey }: { tableKey: string }) {
  useEffect(() => {
    const engine = new AmuHostEngine(tableKey);
    engine.start();
    return () => engine.stop();
  }, [tableKey]);
  return null;
}

function TableView({ tableKey, uid, onExit }: { tableKey: string; uid: string; onExit: (reason?: ExitReason) => void }) {
  const state = useTable(tableKey);
  const { online, ready } = usePresence(tableKey);
  const leaving = useRef(false);
  const seen = useRef(false);
  /** ホストが閉じたあとの最終結果。ホストが画面を閉じてドキュメントが消えても、結果を見続けられるように控えておく */
  const finalTable = useRef<AmuTable | null>(null);
  const [closing, setClosing] = useState(false);

  useEffect(() => startPresence(tableKey, uid), [tableKey, uid]);

  useEffect(() => {
    if (leaving.current) return;
    if (state.kind === 'ready' && state.table.players[uid]) {
      seen.current = true;
      return;
    }
    if (state.kind === 'missing') {
      if (finalTable.current) return;
      onExit(seen.current ? 'closed' : undefined);
      return;
    }
    if (state.kind !== 'ready') return;
    if (seen.current) {
      onExit('kicked');
      return;
    }
    const t = setTimeout(() => onExit(), 6000);
    return () => clearTimeout(t);
  }, [state, uid, onExit]);

  if (state.kind === 'ready' && state.table.phase === 'closed') finalTable.current = state.table;
  if (finalTable.current) {
    const t = finalTable.current;
    const isHost = t.hostId === uid;
    return (
      <Closed
        players={Object.values(t.players).filter((p) => p.name)}
        uid={uid}
        isHost={isHost}
        onHome={() => {
          leaving.current = true;
          if (isHost) void deleteTable(tableKey).catch(() => undefined);
          onExit();
        }}
      />
    );
  }
  if (state.kind !== 'ready') return <div className="aof-loading">接続中…</div>;
  const table = state.table;
  if (!table.players[uid]) return <div className="aof-loading">接続中…</div>;

  return (
    <>
      {table.hostId === uid && !closing ? <HostRunner tableKey={tableKey} /> : null}
      {table.phase === 'lobby' ? (
        <Lobby tableKey={tableKey} uid={uid} table={table} online={online} onLeft={() => onExit()} onLeaving={() => (leaving.current = true)} />
      ) : (
        <>
          <Game
            tableKey={tableKey}
            uid={uid}
            table={table}
            online={online}
            presenceReady={ready}
            menuExtra={<LeaveBar tableKey={tableKey} uid={uid} isHost={table.hostId === uid} onLeft={() => onExit()} onLeaving={() => (leaving.current = true)} onClosing={() => setClosing(true)} />}
          />
        </>
      )}
    </>
  );
}

function SetupNotice() {
  return (
    <div className="aof-home">
      <h3>Firebase が未設定です</h3>
      <p className="aof-note">
        環境変数 <code>VITE_FIREBASE_*</code> を設定して再ビルドしてください。手順は <code>references/AoF_Firebaseセットアップ手順.md</code> を参照。
      </p>
    </div>
  );
}

/** 描画中のエラーで画面が真っ白にならないよう、内容を表示する */
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error('[Amu Poker]', error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="aof-home">
        <h3>エラーが発生しました</h3>
        <p className="aof-error">{this.state.error.message}</p>
        <button
          type="button"
          className="aof-btn aof-btn--accent"
          onClick={() => {
            try {
              sessionStorage.removeItem(KEY_STORE);
            } catch {
              /* ignore */
            }
            location.reload();
          }}
        >
          RELOAD
        </button>
      </div>
    );
  }
}

export default function AmuPoker() {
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
  else
    body = (
      <Home
        uid={uid}
        onEnter={(k) => {
          setNotice(null);
          setKey(k);
        }}
      />
    );

  const clickSound = (e: React.MouseEvent) => {
    const btn = (e.target as HTMLElement).closest('button');
    if (!btn || btn.disabled) return;
    unlockAudio();
    sfx.click();
  };

  return (
    <div className="aof-root amu-root" onClickCapture={clickSound}>
      <ErrorBoundary>{body}</ErrorBoundary>
      {notice && !key ? <ExitNoticeDialog reason={notice} onClose={() => setNotice(null)} /> : null}
    </div>
  );
}

import { useState } from 'react';
import { Dialog } from '../../aof-tournament/ui/Dialog';
import { ANTE, MAX_PLAYERS, MIN_PLAYERS, START_STACK } from '../constants';
import { addBot, kickPlayer, leaveTable, startGame } from '../net/tableApi';
import type { AmuPlayer, AmuTable } from '../types';
import { Logo } from './Logo';

interface Props {
  tableKey: string;
  uid: string;
  table: AmuTable;
  online: Set<string>;
  onLeft: () => void;
  onLeaving?: () => void;
}

const fmt = (n: number) => n.toLocaleString('en-US');

export function Lobby({ tableKey, uid, table, online, onLeft, onLeaving }: Props) {
  const isHost = table.hostId === uid;
  const players = Object.values(table.players).filter((p) => p.name).sort((a, b) => a.joinedAt - b.joinedAt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [kickTarget, setKickTarget] = useState<AmuPlayer | null>(null);

  const run = async (fn: () => void | Promise<void>, fallback: string) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : fallback);
    }
  };

  const start = async () => {
    setBusy(true);
    await run(() => startGame(tableKey), '開始できませんでした');
    setBusy(false);
  };

  const leave = async () => {
    onLeaving?.();
    setBusy(true);
    try {
      await leaveTable(uid, tableKey, isHost);
    } catch {
      /* 退出に失敗しても画面は戻す */
    }
    onLeft();
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(tableKey);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* ignore */
    }
  };

  return (
    <div className="aof-lobby">
      <Logo />
      <div className="aof-keybox">
        <span className="aof-keybox__label">Table key</span>
        <button type="button" className="aof-keybox__key tnum" onClick={copy} aria-label="Table key をコピー">
          {tableKey}
        </button>
        <span className="aof-keybox__hint">{copied ? 'COPIED!' : 'TAP TO COPY'}</span>
      </div>

      <section className="aof-panel">
        <h3>Rules</h3>
        <p className="aof-startnote">
          全員 <b className="tnum">{fmt(START_STACK)}</b> pt でスタート · Ante <b className="tnum">{fmt(ANTE)}</b> pt
        </p>
      </section>

      <section className="aof-panel">
        <h3>
          Players <span className="tnum">{players.length}/{MAX_PLAYERS}</span>
        </h3>
        <ul className="aof-plist">
          {players.map((p) => {
            const on = p.isBot || online.has(p.uid);
            return (
              <li key={p.uid}>
                <span className={`aof-dot ${on ? 'is-on' : ''}`} aria-label={on ? 'online' : 'offline'} />
                <span className="aof-plist__name">{p.name}</span>
                {p.isBot ? <span className="aof-tag aof-tag--bot">BOT</span> : null}
                {p.uid === table.hostId ? <span className="aof-tag">HOST</span> : null}
                {p.uid === uid ? <span className="aof-tag aof-tag--me">YOU</span> : null}
                {isHost && p.uid !== uid ? (
                  <button type="button" className="aof-kick" aria-label={`${p.name} をキック`} onClick={() => setKickTarget(p)}>
                    KICK
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
        {isHost ? (
          <button
            type="button"
            className="aof-btn aof-btn--ghost aof-addbot"
            disabled={players.length >= MAX_PLAYERS}
            onClick={() => void run(() => addBot(tableKey), 'Bot を追加できませんでした')}
          >
            + ADD BOT
          </button>
        ) : null}
      </section>

      {error ? <p className="aof-error">{error}</p> : null}

      {isHost ? (
        <>
          <button type="button" className="aof-btn aof-btn--go aof-btn--big" disabled={busy || players.length < MIN_PLAYERS} onClick={start}>
            {players.length < MIN_PLAYERS ? `WAITING FOR PLAYERS (${MIN_PLAYERS}+)` : 'START'}
          </button>
          <button type="button" className="aof-btn aof-btn--danger" disabled={busy} onClick={() => setConfirmClose(true)}>
            CLOSE TABLE
          </button>
        </>
      ) : (
        <>
          <p className="aof-waiting">ホストの開始を待っています…</p>
          <button type="button" className="aof-btn aof-btn--ghost" disabled={busy} onClick={leave}>
            LEAVE TABLE
          </button>
        </>
      )}

      {kickTarget ? (
        <Dialog
          title="キックの確認"
          onClose={() => setKickTarget(null)}
          footer={
            <>
              <button type="button" className="aof-btn aof-btn--ghost" onClick={() => setKickTarget(null)}>
                CANCEL
              </button>
              <button
                type="button"
                className="aof-btn aof-btn--danger"
                onClick={() => {
                  const t = kickTarget;
                  setKickTarget(null);
                  void run(() => kickPlayer(tableKey, t.uid), 'キックできませんでした');
                }}
              >
                KICK
              </button>
            </>
          }
        >
          <p className="aof-note">
            <b>{kickTarget.name}</b> を Table からキックします。よろしいですか？
          </p>
        </Dialog>
      ) : null}

      {confirmClose ? (
        <Dialog
          title="Close Table"
          onClose={() => setConfirmClose(false)}
          footer={
            <>
              <button type="button" className="aof-btn aof-btn--ghost" onClick={() => setConfirmClose(false)}>
                CANCEL
              </button>
              <button type="button" className="aof-btn aof-btn--danger" disabled={busy} onClick={leave}>
                CLOSE
              </button>
            </>
          }
        >
          <p className="aof-note">テーブルを閉じると、参加者全員がホームに戻ります。よろしいですか？</p>
        </Dialog>
      ) : null}
    </div>
  );
}

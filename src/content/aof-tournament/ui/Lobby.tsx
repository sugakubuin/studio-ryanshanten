import { useState } from 'react';
import { MAX_PLAYERS, MIN_PLAYERS, START_STACK } from '../constants';
import { validateSettings } from '../logic/blinds';
import { chipText } from '../logic/format';
import { addBot, kickPlayer, leaveTable, saveSettings, startGame } from '../net/tableApi';
import type { BlindSettings, PlayerPub, TableDoc } from '../types';
import { BlindEditor, BlindSummary } from './BlindEditor';
import { Dialog } from './Dialog';
import { Logo } from './Logo';
import { sfx, unlockAudio } from './sfx';

interface Props {
  tableKey: string;
  uid: string;
  table: TableDoc;
  online: Set<string>;
  onLeft: () => void;
  /** 自分から退出・解散を始める直前に呼ぶ(「外された」通知と区別するため) */
  onLeaving?: () => void;
}

export function Lobby({ tableKey, uid, table, online, onLeft, onLeaving }: Props) {
  const api = { save: saveSettings, start: startGame, leave: leaveTable, kick: kickPlayer, addBot };
  const isHost = table.hostId === uid;
  const players = Object.values(table.players).sort((a, b) => a.joinedAt - b.joinedAt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState<BlindSettings | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);
  const [kickTarget, setKickTarget] = useState<PlayerPub | null>(null);
  const valid = validateSettings(table.settings).errors.length === 0;
  const draftErrors = editing ? validateSettings(editing).errors : [];

  /** 通信の失敗を画面に出す共通処理 */
  const run = async (fn: () => void | Promise<void>, fallback: string) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : fallback);
    }
  };

  const start = async () => {
    unlockAudio();
    sfx.click();
    setBusy(true);
    await run(() => api.start(tableKey), '開始できませんでした');
    setBusy(false);
  };

  const leave = async () => {
    onLeaving?.();
    setBusy(true);
    try {
      await api.leave(uid, tableKey, isHost);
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

  const saveBlinds = async () => {
    if (!editing || draftErrors.length) return;
    await run(() => api.save(tableKey, editing), '保存できませんでした');
    setEditing(null);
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
        <h3>
          Blinds
          {isHost ? (
            <button
              type="button"
              className="aof-icon-btn aof-gear"
              aria-label="Blinds の設定"
              onClick={() => setEditing(structuredClone(table.settings))}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
              </svg>
            </button>
          ) : null}
        </h3>
        <p className="aof-startnote">
          全員 <b className="tnum">{chipText(START_STACK)}</b> chips でスタート
        </p>
        <BlindSummary settings={table.settings} />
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
                  <button
                    type="button"
                    className="aof-kick"
                    aria-label={`${p.name} をキック`}
                    onClick={() => setKickTarget(p)}
                  >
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
            onClick={() => void run(() => api.addBot(tableKey), 'Bot を追加できませんでした')}
          >
            + ADD BOT
          </button>
        ) : null}
      </section>

      {error ? <p className="aof-error">{error}</p> : null}

      {isHost ? (
        <>
          <button
            type="button"
            className="aof-btn aof-btn--go aof-btn--big"
            disabled={busy || players.length < MIN_PLAYERS || !valid}
            onClick={start}
          >
            {players.length < MIN_PLAYERS ? 'WAITING FOR PLAYERS' : 'START'}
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

      {editing ? (
        <Dialog
          title="Blinds Settings"
          fixed
          onClose={() => setEditing(null)}
          footer={
            <>
              <button type="button" className="aof-btn aof-btn--ghost" onClick={() => setEditing(null)}>
                CANCEL
              </button>
              <button type="button" className="aof-btn aof-btn--accent" disabled={draftErrors.length > 0} onClick={saveBlinds}>
                SAVE
              </button>
            </>
          }
        >
          <p className="aof-startnote">
            全員 <b className="tnum">{chipText(START_STACK)}</b> chips でスタート
          </p>
          <BlindEditor value={editing} onChange={setEditing} />
        </Dialog>
      ) : null}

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
                  const target = kickTarget;
                  setKickTarget(null);
                  void run(() => api.kick(tableKey, target.uid), 'キックできませんでした');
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

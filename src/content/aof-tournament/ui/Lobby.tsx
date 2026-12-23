import { useState } from 'react';
import { MAX_PLAYERS, MIN_PLAYERS } from '../constants';
import { validateSettings } from '../logic/blinds';
import { leaveTable, saveSettings, startGame } from '../net/tableApi';
import type { TableDoc } from '../types';
import { BlindEditor, BlindSummary } from './BlindEditor';
import { sfx, unlockAudio } from './sfx';

interface Props {
  tableKey: string;
  uid: string;
  table: TableDoc;
  online: Set<string>;
  onLeft: () => void;
}

export function Lobby({ tableKey, uid, table, online, onLeft }: Props) {
  const isHost = table.hostId === uid;
  const players = Object.values(table.players).sort((a, b) => a.joinedAt - b.joinedAt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const valid = validateSettings(table.settings).errors.length === 0;

  const start = async () => {
    unlockAudio();
    sfx.click();
    setBusy(true);
    setError(null);
    try {
      await startGame(tableKey);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start');
    } finally {
      setBusy(false);
    }
  };

  const leave = async () => {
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
      <div className="aof-keybox">
        <span className="aof-keybox__label">Table key</span>
        <button type="button" className="aof-keybox__key tnum" onClick={copy} aria-label="Copy table key">
          {tableKey}
        </button>
        <span className="aof-keybox__hint">{copied ? 'Copied!' : 'Tap to copy · share with friends'}</span>
      </div>

      <section className="aof-panel">
        <h3>
          Players <span className="tnum">{players.length}/{MAX_PLAYERS}</span>
        </h3>
        <ul className="aof-plist">
          {players.map((p) => (
            <li key={p.uid}>
              <span className={`aof-dot ${online.has(p.uid) ? 'is-on' : ''}`} aria-label={online.has(p.uid) ? 'online' : 'offline'} />
              <span className="aof-plist__name">{p.name}</span>
              {p.uid === table.hostId ? <span className="aof-tag">HOST</span> : null}
              {p.uid === uid ? <span className="aof-tag aof-tag--me">YOU</span> : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="aof-panel">
        <h3>Blinds</h3>
        {isHost ? (
          <BlindEditor initial={table.settings} onChange={(s) => void saveSettings(tableKey, s)} />
        ) : (
          <BlindSummary settings={table.settings} />
        )}
        <p className="aof-note">Everyone starts with 60,000 chips.</p>
      </section>

      {error ? <p className="aof-error">{error}</p> : null}

      {isHost ? (
        <button
          type="button"
          className="aof-btn aof-btn--primary aof-btn--big"
          disabled={busy || players.length < MIN_PLAYERS || !valid}
          onClick={start}
        >
          {players.length < MIN_PLAYERS ? 'Waiting for players…' : 'Start tournament'}
        </button>
      ) : (
        <p className="aof-waiting">Waiting for the host to start…</p>
      )}
      <button type="button" className="aof-link" disabled={busy} onClick={leave}>
        {isHost ? 'Close table' : 'Leave table'}
      </button>
    </div>
  );
}

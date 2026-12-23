import { useState } from 'react';
import { LIMITS } from '../constants';
import { createTable, joinTable, JoinError, keyError, nameError } from '../net/tableApi';
import type { DemoScreen } from './demoTypes';
import { Logo } from './Logo';
import { sfx, unlockAudio } from './sfx';

interface Props {
  uid: string;
  notice?: string | null;
  onEnter: (key: string) => void;
  onOpen: (s: DemoScreen) => void;
  /** デモ用: 通信の代わりに差し込む処理 */
  api?: {
    create: (uid: string, name: string) => Promise<string>;
    join: (uid: string, key: string, name: string) => Promise<void>;
  };
  hint?: string;
}

const loadName = () => {
  try {
    return localStorage.getItem('aof.name') ?? '';
  } catch {
    return '';
  }
};

export function Home({ uid, notice, onEnter, onOpen, api, hint }: Props) {
  const [name, setName] = useState(loadName);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(notice ?? null);
  const last = (() => {
    try {
      return localStorage.getItem('aof.lastKey');
    } catch {
      return null;
    }
  })();

  const remember = (k: string) => {
    try {
      localStorage.setItem('aof.name', name.trim());
      localStorage.setItem('aof.lastKey', k);
    } catch {
      /* ignore */
    }
  };

  const run = async (fn: () => Promise<string>) => {
    unlockAudio();
    sfx.click();
    const ne = nameError(name);
    if (ne) return setError(ne);
    setBusy(true);
    setError(null);
    try {
      const k = await fn();
      remember(k);
      onEnter(k);
    } catch (e) {
      setError(e instanceof JoinError ? e.message : e instanceof Error ? e.message : 'エラーが発生しました');
    } finally {
      setBusy(false);
    }
  };

  const create = () => run(() => (api?.create ?? createTable)(uid, name));
  const join = (k: string) => () =>
    run(async () => {
      const ke = keyError(k);
      if (ke) throw new JoinError(ke);
      await (api?.join ?? joinTable)(uid, k, name);
      return k;
    });

  return (
    <div className="aof-home">
      <Logo />

      <label className="aof-field">
        <span>Display name</span>
        <input
          value={name}
          maxLength={LIMITS.nameMax + 4}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
          autoComplete="nickname"
        />
      </label>

      <button type="button" className="aof-btn aof-btn--primary aof-btn--big" disabled={busy} onClick={create}>
        CREATE TABLE
      </button>

      <div className="aof-divider">OR JOIN</div>

      <form
        className="aof-join"
        onSubmit={(e) => {
          e.preventDefault();
          void join(key)();
        }}
      >
        <input
          className="aof-keyinput tnum"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={6}
          value={key}
          onChange={(e) => setKey(e.target.value.replace(/\D/g, ''))}
          placeholder="Enter Table Key"
          aria-label="Table key"
        />
        <button type="submit" className="aof-btn aof-btn--accent" disabled={busy || key.length !== 6}>
          JOIN
        </button>
      </form>

      {last ? (
        <button type="button" className="aof-link" disabled={busy} onClick={join(last)}>
          Rejoin table {last}
        </button>
      ) : null}

      {api ? hint ? <p className="aof-note aof-demohint">{hint}</p> : null : <DemoLauncher onOpen={onOpen} />}

      {error ? (
        <p className="aof-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function DemoLauncher({ onOpen }: { onOpen: (s: DemoScreen) => void }) {
  const go = (s: DemoScreen) => () => {
    unlockAudio();
    onOpen(s);
  };
  return (
    <div className="aof-demo">
      <div className="aof-divider">OFFLINE DEMO</div>
      <div className="aof-row">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" className="aof-btn aof-btn--ghost" onClick={go({ t: 'game', bots: n })}>
            vs Bot {n} 人
          </button>
        ))}
      </div>
      <div className="aof-row">
        <button type="button" className="aof-btn aof-btn--accent" onClick={go({ t: 'flow', role: 'host' })}>
          Host flow
        </button>
        <button type="button" className="aof-btn aof-btn--accent" onClick={go({ t: 'flow', role: 'guest' })}>
          Guest flow
        </button>
        <button type="button" className="aof-btn aof-btn--accent" onClick={go({ t: 'result' })}>
          Game set
        </button>
        <button type="button" className="aof-btn aof-btn--accent" onClick={go({ t: 'gallery' })}>
          演出確認
        </button>
      </div>
    </div>
  );
}

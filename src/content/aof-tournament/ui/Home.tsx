import { useState } from 'react';
import { LIMITS } from '../constants';
import { createTable, joinTable, JoinError, keyError, nameError } from '../net/tableApi';
import { sfx, unlockAudio } from './sfx';

interface Props {
  uid: string;
  notice?: string | null;
  onEnter: (key: string) => void;
}

const loadName = () => {
  try {
    return localStorage.getItem('aof.name') ?? '';
  } catch {
    return '';
  }
};

export function Home({ uid, notice, onEnter }: Props) {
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
      setError(e instanceof JoinError ? e.message : e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  };

  const create = () => run(() => createTable(uid, name));
  const join = (k: string) => () =>
    run(async () => {
      const ke = keyError(k);
      if (ke) throw new JoinError(ke);
      await joinTable(uid, k, name);
      return k;
    });

  return (
    <div className="aof-home">
      <div className="aof-logo" aria-hidden="true">
        <span className="aof-logo__chip" />
        <span className="aof-logo__text">
          ALL-IN <em>or</em> FOLD
        </span>
      </div>
      <p className="aof-tagline">Push or die. A 2–6 player pre-flop poker tournament.</p>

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
        Create table
      </button>

      <div className="aof-divider">or join</div>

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
          placeholder="6-digit key"
          aria-label="Table key"
        />
        <button type="submit" className="aof-btn aof-btn--accent" disabled={busy || key.length !== 6}>
          Join
        </button>
      </form>

      {last ? (
        <button type="button" className="aof-link" disabled={busy} onClick={join(last)}>
          Rejoin table {last}
        </button>
      ) : null}

      {error ? (
        <p className="aof-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

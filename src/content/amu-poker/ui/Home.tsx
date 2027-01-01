import { useState } from 'react';
import { Link } from 'react-router-dom';
import { NAME_MAX } from '../constants';
import { createTable, joinTable, JoinError, keyError, nameError } from '../net/tableApi';
import { Logo } from './Logo';

interface Props {
  uid: string;
  onEnter: (key: string) => void;
}

const NAME_STORE = 'amu.name';
const loadName = () => {
  try {
    return localStorage.getItem(NAME_STORE) ?? localStorage.getItem('aof.name') ?? '';
  } catch {
    return '';
  }
};

export function Home({ uid, onEnter }: Props) {
  const [name, setName] = useState(loadName);
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<string>) => {
    const ne = nameError(name);
    if (ne) return setError(ne);
    setBusy(true);
    setError(null);
    try {
      const k = await fn();
      try {
        localStorage.setItem(NAME_STORE, name.trim());
      } catch {
        /* ignore */
      }
      onEnter(k);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'エラーが発生しました');
    } finally {
      setBusy(false);
    }
  };

  const join = () =>
    run(async () => {
      const ke = keyError(key);
      if (ke) throw new JoinError(ke);
      await joinTable(uid, key, name);
      return key;
    });

  return (
    <div className="aof-home">
      <Logo />

      <label className="aof-field">
        <span>Player name</span>
        <input
          value={name}
          maxLength={NAME_MAX + 4}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
          autoComplete="nickname"
        />
      </label>

      <button type="button" className="aof-btn aof-btn--primary aof-btn--big" disabled={busy} onClick={() => run(() => createTable(uid, name))}>
        CREATE TABLE
      </button>

      <div className="aof-divider">OR</div>

      <form
        className="aof-join"
        onSubmit={(e) => {
          e.preventDefault();
          void join();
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

      {error ? (
        <p className="aof-error" role="alert">
          {error}
        </p>
      ) : null}
      <p className="aof-ver">ver. 1.1</p>
      <Link className="aof-studio-link" to="/#works">
        STUDIO RYANSHANTEN
      </Link>
    </div>
  );
}

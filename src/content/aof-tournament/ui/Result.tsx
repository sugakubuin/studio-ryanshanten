import { useState } from 'react';
import { rematch } from '../net/tableApi';
import type { TableDoc } from '../types';
import { Confetti } from './Confetti';

interface Props {
  tableKey: string;
  uid: string;
  table: TableDoc;
  onHome: () => void;
  /** デモ用: 通信の代わりに差し込む処理 */
  onRematch?: () => void | Promise<void>;
}

/** GAME SET: 最終順位だけを表示する。 */
export function Result({ tableKey, uid, table, onHome, onRematch }: Props) {
  const isHost = table.hostId === uid;
  const [busy, setBusy] = useState(false);
  const ranking = Object.values(table.players).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || a.seat - b.seat);

  return (
    <div className="aof-result-screen">
      {ranking[0]?.uid === uid ? <Confetti count={60} /> : null}
      <h2 className="aof-gameset">GAME SET</h2>

      <ol className="aof-rank">
        {ranking.map((p) => (
          <li key={p.uid} className={`${p.uid === uid ? 'is-me' : ''} aof-rank--${Math.min(p.rank ?? 4, 4)}`}>
            <span className="aof-rank__n tnum">{p.rank ?? '–'}</span>
            <span className="aof-rank__name">{p.name}</span>
          </li>
        ))}
      </ol>

      {isHost ? (
        <button
          type="button"
          className="aof-btn aof-btn--primary aof-btn--big"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await (onRematch ?? (() => rematch(tableKey)))();
            } finally {
              setBusy(false);
            }
          }}
        >
          Rematch
        </button>
      ) : (
        <p className="aof-waiting">ホストが Rematch を始めるのを待っています…</p>
      )}
      <button type="button" className="aof-link" onClick={onHome}>
        テーブルを抜ける
      </button>
    </div>
  );
}

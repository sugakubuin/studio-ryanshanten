import { useState } from 'react';
import { rematch } from '../net/tableApi';
import type { TableDoc } from '../types';
import { chipText } from '../logic/format';
import { Confetti } from './Confetti';
import { HistoryModal } from './History';
import { useMyHoles } from '../net/hooks';

interface Props {
  tableKey: string;
  uid: string;
  table: TableDoc;
  onHome: () => void;
}

export function Result({ tableKey, uid, table, onHome }: Props) {
  const isHost = table.hostId === uid;
  const [busy, setBusy] = useState(false);
  const [hist, setHist] = useState(false);
  const myHoles = useMyHoles(tableKey, uid, table.gameId);
  const ranking = Object.values(table.players).sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || a.seat - b.seat);
  const champ = ranking[0];

  return (
    <div className="aof-result-screen">
      {champ?.uid === uid ? <Confetti count={60} /> : null}
      <p className="aof-eyebrow">Tournament complete</p>
      <h3 className="aof-champ-name">{champ?.name}</h3>
      <p className="aof-note">takes the title · {table.handCount} hands</p>

      <ol className="aof-rank">
        {ranking.map((p) => (
          <li key={p.uid} className={p.uid === uid ? 'is-me' : ''}>
            <span className="aof-rank__n tnum">{p.rank ?? '–'}</span>
            <span className="aof-rank__name">{p.name}</span>
            {p.rank === 1 ? <span className="aof-tag">WINNER</span> : null}
            <span className="tnum aof-rank__stack">{p.rank === 1 ? chipText(p.stack) : ''}</span>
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
              await rematch(tableKey);
            } finally {
              setBusy(false);
            }
          }}
        >
          Rematch
        </button>
      ) : (
        <p className="aof-waiting">Waiting for the host to start a rematch…</p>
      )}
      <button type="button" className="aof-btn aof-btn--ghost" onClick={() => setHist(true)}>
        Hand history
      </button>
      <button type="button" className="aof-link" onClick={onHome}>
        Leave table
      </button>
      {hist ? <HistoryModal tableKey={tableKey} gameId={table.gameId} uid={uid} myHoles={myHoles} onClose={() => setHist(false)} /> : null}
    </div>
  );
}

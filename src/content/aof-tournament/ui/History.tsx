import { chipText } from '../logic/format';
import { useContext } from 'react';
import { IOContext } from './io';
import type { HandRecord } from '../types';
import { Card } from './Card';

interface Props {
  tableKey: string;
  gameId: string;
  uid: string;
  myHoles: Record<string, string[]>;
  onClose: () => void;
}

function Record_({ r, uid, myHoles }: { r: HandRecord; uid: string; myHoles: Record<string, string[]> }) {
  const uids = Object.keys(r.startStacks).sort((a, b) => r.seats[a] - r.seats[b]);
  return (
    <article className="aof-hist">
      <header>
        <b>Hand #{r.no}</b>
        <span className="tnum">
          {chipText(r.sbAmt)} / {chipText(r.bbAmt)}
        </span>
      </header>
      <div className="aof-hist__board">
        {r.board.length ? r.board.map((c) => <Card key={c} card={c} size="xs" />) : <em>ショーダウンなし</em>}
      </div>
      <ul>
        {uids.map((u) => {
          const cards = r.shown[u] ?? (u === uid ? myHoles[String(r.no)] : undefined);
          const act = r.acts[u];
          const res = r.results[u];
          return (
            <li key={u} className={res && res.won > 0 ? 'is-win' : ''}>
              <span className="aof-hist__name">{r.names[u]}</span>
              <span className="aof-hist__cards">
                {cards ? cards.map((c) => <Card key={c} card={c} size="xs" dim={act === 'fold'} />) : null}
              </span>
              <span className="tnum aof-hist__stack">{chipText(r.startStacks[u])}</span>
              <span className={`aof-hist__act aof-hist__act--${act ?? 'none'}`}>
                {act === 'fold' ? 'FOLD' : act === 'allin' ? 'ALL-IN' : act === 'skip' ? '—' : ''}
              </span>
              <span className="tnum aof-hist__won">{res && res.won > 0 ? `+${chipText(res.won)}` : ''}</span>
              {res?.handName ? <span className="aof-hist__hand">{res.handName}</span> : null}
            </li>
          );
        })}
      </ul>
      <p className="aof-hist__pots tnum">
        {r.pots.map((p, i) => (
          <span key={i}>
            {i === 0 ? 'Main pot' : `Side pot ${i}`} {chipText(p.amount)} → {p.winners.map((w) => r.names[w]).join(', ')}
          </span>
        ))}
        {r.refund ? <span>{r.names[r.refund.uid]} に {chipText(r.refund.amount)} を返却</span> : null}
      </p>
    </article>
  );
}

export function HistoryModal({ tableKey, gameId, uid, myHoles, onClose }: Props) {
  const records = useContext(IOContext).useHandRecords(tableKey, gameId, true);
  return (
    <div className="aof-modal" role="dialog" aria-modal="true" aria-label="Hand history">
      <div className="aof-modal__sheet">
        <header className="aof-modal__head">
          <h3>Hand history</h3>
          <button type="button" className="aof-icon-btn" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className="aof-modal__body">
          {records.length === 0 ? <p className="aof-note">まだ Hand がありません。</p> : null}
          {records.map((r) => (
            <Record_ key={r.no} r={r} uid={uid} myHoles={myHoles} />
          ))}
        </div>
      </div>
    </div>
  );
}

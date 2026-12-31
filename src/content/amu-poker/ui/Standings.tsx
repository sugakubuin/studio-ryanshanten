import type { ReactNode } from 'react';
import { Dialog } from '../../aof-tournament/ui/Dialog';
import { START_STACK } from '../constants';
import { netOf, type AmuPlayer } from '../types';

const fmt = (n: number) => n.toLocaleString('en-US');
export const signed = (n: number) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : '0');

/** 純増(現在の持ち点 − 初期点 − 追加したチップ)の順位。 */
export function Standings({ players, uid, onClose, extra }: { players: AmuPlayer[]; uid: string; onClose: () => void; extra?: ReactNode }) {
  const rows = players
    .map((p) => ({ p, net: netOf(p, START_STACK) }))
    .sort((a, b) => b.net - a.net || b.p.stack - a.p.stack);
  return (
    <Dialog
      title="Standings"
      onClose={onClose}
      footer={
        <button type="button" className="aof-btn aof-btn--accent" onClick={onClose}>
          OK
        </button>
      }
    >
      <ol className="amu-stand">
        {rows.map(({ p, net }, i) => (
          <li key={p.uid} className={p.uid === uid ? 'is-me' : ''}>
            <b className="tnum">{i + 1}</b>
            <span className="amu-stand__name">{p.name}</span>
            <span className="tnum amu-stand__pt">{fmt(p.stack)}</span>
            <span className={`tnum amu-stand__net ${net > 0 ? 'is-up' : net < 0 ? 'is-down' : ''}`}>{signed(net)}</span>
          </li>
        ))}
      </ol>
      <p className="aof-note">NET = 持ち点 − {fmt(START_STACK)} − 追加したチップ</p>
      {extra}
    </Dialog>
  );
}

import { Logo } from './Logo';
import { START_STACK } from '../constants';
import { netOf, type AmuPlayer } from '../types';
import { signed } from './Standings';

const fmt = (n: number) => n.toLocaleString('en-US');

/** テーブルが閉じられたときの、各プレイヤーの純増減の表。 */
export function Closed({ players, uid, isHost, onHome }: { players: AmuPlayer[]; uid: string; isHost: boolean; onHome: () => void }) {
  const rows = players
    .map((p) => ({ p, net: netOf(p, START_STACK) }))
    .sort((a, b) => b.net - a.net || b.p.stack - a.p.stack);
  return (
    <div className="aof-lobby amu-closed">
      <Logo />
      <h2 className="amu-closed__title">TABLE CLOSED</h2>
      <section className="aof-panel">
        <table className="amu-net">
          <thead>
            <tr>
              <th>#</th>
              <th className="is-name">Player</th>
              <th>Points</th>
              <th>Added</th>
              <th>NET</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, net }, i) => (
              <tr key={p.uid} className={p.uid === uid ? 'is-me' : ''}>
                <td className="tnum">{i + 1}</td>
                <td className="is-name">{p.name}</td>
                <td className="tnum">{fmt(p.stack)}</td>
                <td className="tnum">{p.added > 0 ? `+${fmt(p.added)}` : '-'}</td>
                <td className={`tnum amu-net__net ${net > 0 ? 'is-up' : net < 0 ? 'is-down' : ''}`}>{signed(net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="aof-note">NET = Points − {fmt(START_STACK)} − Added</p>
      </section>
      <button type="button" className="aof-btn aof-btn--accent aof-btn--big" onClick={onHome}>
        {isHost ? 'CLOSE & HOME' : 'HOME'}
      </button>
    </div>
  );
}

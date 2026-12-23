import { useEffect, useRef, useState } from 'react';
import { STREET_MS } from '../constants';
import { FX_MS, FX_PRIORITY, fxWaitMs } from '../logic/moments';
import type { MomentKind } from '../types';
import { FX_LABEL, FX_SHAKE, MomentFx } from './MomentFx';
import { unlockAudio } from './sfx';

const INFO: Record<MomentKind, string> = {
  pair: 'ホールカード 1 枚がボードとペアになる',
  twopair: 'ホールカード 2 枚ともボードとペアになる',
  trips: 'ボードのペアにホールカード 1 枚が合わさる',
  set: 'ポケットペアにボードの 1 枚が合わさる',
  straight: '5 枚が連続する',
  flush: '5 枚が同じスート',
  fullhouse: 'スリーカードとペア',
  quads: '同じランクが 4 枚',
  straightflush: 'ストレートとフラッシュが同時に成立',
  royal: '同じスートの A–K–Q–J–10',
};

const ORDER: MomentKind[] = ['pair', 'twopair', 'trips', 'set', 'straight', 'flush', 'fullhouse', 'quads', 'straightflush', 'royal'];
const SEATS = [
  { uid: 'a', name: 'Ace', left: 50, top: 14 },
  { uid: 'b', name: 'Bluff', left: 14, top: 62 },
  { uid: 'me', name: 'You', left: 50, top: 86 },
];

/** デモ演出確認画面: すべてのヒット演出をここから再生できる。 */
export function FxGallery({ onExit }: { onExit: () => void }) {
  const [cur, setCur] = useState<{ kind: MomentKind; n: number; uid: string } | null>(() => {
    const k = new URLSearchParams(window.location.search).get('play') as MomentKind | null;
    return k && ORDER.includes(k) ? { kind: k, n: 1, uid: 'a' } : null;
  });
  const [all, setAll] = useState(false);
  const [seatIdx, setSeatIdx] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const play = (kind: MomentKind) => {
    unlockAudio();
    setCur((c) => ({ kind, n: (c?.n ?? 0) + 1, uid: SEATS[seatIdx].uid }));
  };

  useEffect(() => {
    if (!all) return;
    let i = 0;
    const step = () => {
      if (i >= ORDER.length) {
        setAll(false);
        return;
      }
      const kind = ORDER[i++];
      setCur((c) => ({ kind, n: (c?.n ?? 0) + 1, uid: SEATS[seatIdx].uid }));
      timer.current = setTimeout(step, FX_MS[kind] + 500);
    };
    step();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all]);

  const shake = cur ? FX_SHAKE[cur.kind] : undefined;
  return (
    <div className="aof-gallery">
      <header className="aof-gallery__head">
        <b>演出確認</b>
        <button type="button" className="aof-link" onClick={onExit}>
          戻る
        </button>
      </header>

      <div className="aof-gallery__stage">
        <div className={`aof-felt ${shake ? `is-shake-${shake}` : ''}`}>
          <div className="aof-felt__rim" />
          {SEATS.map((s) => (
            <div key={s.uid} className="aof-seat" style={{ left: `${s.left}%`, top: `${s.top}%` }}>
              <span className="aof-seat__box">
                <span className="aof-seat__name">{s.name}</span>
                <span className="aof-seat__stack tnum">15.0BB</span>
              </span>
            </div>
          ))}
          {cur ? (
            <MomentFx
              key={cur.n}
              items={[{ kind: cur.kind, uid: cur.uid }]}
              anchor={(u) => {
                const s = SEATS.find((x) => x.uid === u) ?? SEATS[0];
                return { left: s.left, top: s.top };
              }}
              name={(u) => SEATS.find((x) => x.uid === u)?.name ?? ''}
              onEnd={() => undefined}
            />
          ) : null}
        </div>
      </div>

      <div className="aof-row aof-gallery__ctl">
        <button type="button" className="aof-btn aof-btn--accent" disabled={all} onClick={() => { unlockAudio(); setAll(true); }}>
          Play all
        </button>
        <label className="aof-gallery__seat">
          Seat
          <select value={seatIdx} onChange={(e) => setSeatIdx(Number(e.target.value))}>
            {SEATS.map((s, i) => (
              <option key={s.uid} value={i}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      <ul className="aof-gallery__list">
        {[...FX_PRIORITY].reverse().map((kind) => (
          <li key={kind}>
            <button type="button" className={cur?.kind === kind ? 'is-on' : ''} onClick={() => play(kind)}>
              <b>{FX_LABEL[kind]}</b>
              <span>{INFO[kind]}</span>
              <em className="tnum">
                {(FX_MS[kind] / 1000).toFixed(1)}s · next board +{((fxWaitMs([{ kind, uid: 'x' }], STREET_MS) - STREET_MS) / 1000).toFixed(1)}s
              </em>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { FX_MS } from '../logic/moments';
import type { MomentItem, MomentKind } from '../types';
import { sfx } from './sfx';

export const FX_LABEL: Record<MomentKind, string> = {
  pair: 'PAIR!',
  twopair: 'TWO PAIR!',
  trips: 'TRIPS!',
  set: 'SET!!',
  straight: 'STRAIGHT!',
  flush: 'FLUSH!',
  fullhouse: 'FULL HOUSE!',
  quads: 'QUADS!!!',
  straightflush: 'STRAIGHT FLUSH!!',
  royal: 'ROYAL FLUSH!!!',
};

/** 画面を揺らす演出 */
export const FX_SHAKE: Partial<Record<MomentKind, 'soft' | 'hard'>> = {
  trips: 'soft', set: 'hard', quads: 'hard', straightflush: 'hard', royal: 'hard', fullhouse: 'soft',
};

const RINGS: Record<MomentKind, number> = {
  pair: 1, twopair: 2, trips: 2, set: 3, straight: 1, flush: 1, fullhouse: 3, quads: 4, straightflush: 3, royal: 4,
};
const SPARKS: Record<MomentKind, number> = {
  pair: 10, twopair: 18, trips: 24, set: 38, straight: 26, flush: 28, fullhouse: 46, quads: 64, straightflush: 84, royal: 120,
};
const PALETTE: Record<MomentKind, string[]> = {
  pair: ['#ffd23f', '#fff3b0'],
  twopair: ['#ffd23f', '#ff9f1c', '#fff3b0'],
  trips: ['#3ddc97', '#b8ffd9', '#ffd23f'],
  set: ['#ff3b5c', '#ffd23f', '#fff'],
  straight: ['#35c8ff', '#b3ecff', '#fff'],
  flush: ['#7c4dff', '#35c8ff', '#fff'],
  fullhouse: ['#ffd23f', '#ff9f1c', '#fff3b0'],
  quads: ['#fff', '#ffd23f', '#ff3b5c', '#35c8ff'],
  straightflush: ['#ff3b5c', '#ffd23f', '#3ddc97', '#35c8ff', '#9d6bff'],
  royal: ['#ffd23f', '#fff3b0', '#ff9f1c', '#fff'],
};
const SUIT_RAIN = ['♠', '♥', '♦', '♣'];

interface Props {
  items: MomentItem[];
  /** uid → テーブル上の位置(felt に対する %) */
  anchor: (uid: string) => { left: number; top: number };
  name: (uid: string) => string;
  onEnd?: () => void;
}

/** ヒットの専用演出。felt の上に重ねて表示する。 */
export function MomentFx({ items, anchor, name, onEnd }: Props) {
  const main = items[0];
  const kind = main.kind;
  const dur = Math.max(...items.map((i) => FX_MS[i.kind]));
  const [alive, setAlive] = useState(true);

  useEffect(() => {
    sfx.fx(kind);
    const t = setTimeout(() => {
      setAlive(false);
      onEnd?.();
    }, dur);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const origin = anchor(main.uid);
  const sparks = useMemo(() => {
    const pal = PALETTE[kind];
    const rain = kind === 'flush';
    return Array.from({ length: SPARKS[kind] }, (_, i) => {
      const a = Math.random() * Math.PI * 2;
      const r = 60 + Math.random() * (kind === 'royal' || kind === 'quads' ? 260 : 170);
      return {
        dx: rain ? (Math.random() - 0.5) * 380 : Math.cos(a) * r,
        dy: rain ? 420 + Math.random() * 80 : Math.sin(a) * r,
        x: rain ? Math.random() * 100 : origin.left,
        y: rain ? -8 : origin.top,
        size: 5 + Math.random() * 7,
        delay: Math.random() * (dur * 0.35),
        color: pal[i % pal.length],
        glyph: rain ? SUIT_RAIN[i % 4] : '',
        life: 700 + Math.random() * 900,
      };
    });
  }, [kind, origin.left, origin.top, dur]);

  if (!alive) return null;
  const rings = Array.from({ length: RINGS[kind] }, (_, i) => i);

  return (
    <div className={`aof-fx aof-fx--${kind}`} style={{ ['--dur' as string]: `${dur}ms` }} aria-live="polite">
      <div className="aof-fx__bg" />
      {kind === 'straight' ? <div className="aof-fx__lines" /> : null}
      {kind === 'flush' ? <div className="aof-fx__wave" /> : null}
      {kind === 'fullhouse' || kind === 'straightflush' || kind === 'royal' ? <div className="aof-fx__rays" /> : null}
      {kind === 'quads' || kind === 'royal' ? <div className="aof-fx__flash" /> : null}
      {rings.map((i) => (
        <i
          key={i}
          className="aof-fx__ring"
          style={{ left: `${origin.left}%`, top: `${origin.top}%`, animationDelay: `${i * 160}ms` }}
        />
      ))}
      {sparks.map((p, i) => (
        <i
          key={i}
          className={`aof-fx__spark ${p.glyph ? 'is-glyph' : ''}`}
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            width: p.glyph ? undefined : p.size,
            height: p.glyph ? undefined : p.size,
            fontSize: p.glyph ? p.size * 2.4 : undefined,
            color: p.color,
            background: p.glyph ? 'none' : p.color,
            animationDelay: `${p.delay}ms`,
            animationDuration: `${p.life}ms`,
            ['--dx' as string]: `${p.dx}px`,
            ['--dy' as string]: `${p.dy}px`,
          }}
        >
          {p.glyph}
        </i>
      ))}
      <div className="aof-fx__banner">
        <b>{FX_LABEL[kind]}</b>
        <span>{name(main.uid)}</span>
      </div>
      {items.map((m) => {
        const a = anchor(m.uid);
        return (
          <span key={m.uid + m.kind} className={`aof-fx__tag aof-fx__tag--${m.kind}`} style={{ left: `${a.left}%`, top: `${a.top}%` }}>
            {FX_LABEL[m.kind]}
          </span>
        );
      })}
    </div>
  );
}

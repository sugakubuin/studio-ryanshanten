import { useRef, useState } from 'react';
import { Card } from './Card';

interface Props {
  card: string;
  done: boolean;
  onDone: () => void;
}

/** リバーのスクイーズ: ドラッグで少しずつめくる。最後までめくると「絞り終わり」。 */
export function PeelCard({ card, done, onDone }: Props) {
  const [p, setP] = useState(done ? 1 : 0);
  const drag = useRef<{ x: number; y: number; base: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const progress = done ? 1 : p;

  const move = (e: React.PointerEvent) => {
    if (!drag.current || !box.current) return;
    const h = box.current.getBoundingClientRect().height;
    const d = Math.hypot(e.clientX - drag.current.x, e.clientY - drag.current.y) / (h * 0.85);
    const next = Math.min(1, Math.max(drag.current.base, drag.current.base + d));
    setP(next);
    if (next >= 0.92) {
      drag.current = null;
      setP(1);
      onDone();
    }
  };

  return (
    <div
      ref={box}
      className={`aof-peel ${progress >= 1 ? 'is-done' : ''}`}
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        if (progress >= 1) return;
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        drag.current = { x: e.clientX, y: e.clientY, base: p };
      }}
      onPointerMove={move}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <Card card={card} size="xl" />
      <div className="aof-peel__cover" style={{ clipPath: `inset(0 0 ${progress * 100}% 0)` }}>
        <Card size="xl" />
      </div>
      {progress < 1 ? (
        <span className="aof-peel__hint" style={{ opacity: 1 - progress }}>
          Drag to squeeze
        </span>
      ) : null}
    </div>
  );
}

import { useEffect, useRef } from 'react';
import { cardId } from '../logic/cards';
import type { SqueezeSession } from './squeeze/squeeze';

interface Props {
  card: string;
  done: boolean;
  onDone: () => void;
}

/**
 * リバーのスクイーズ。references/squeeze のコードで、カードの角をつかんで
 * 立体的にめくる。コード(とコートカードの SVG)は初回のスクイーズまで読み込まない。
 */
export function PeelCard({ card, done, onDone }: Props) {
  const overlay = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cb = useRef(onDone);
  cb.current = onDone;
  const wasDone = useRef(done);

  useEffect(() => {
    let dead = false;
    let session: SqueezeSession | null = null;
    void (async () => {
      const [art, sq] = await Promise.all([import('./squeeze/cardArt'), import('./squeeze/squeeze')]);
      await Promise.race([art.artReady, new Promise((r) => setTimeout(r, 4000))]);
      await art.fontsReady;
      if (dead || !overlay.current || !canvas.current) return;
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      session = sq.attachSqueeze(overlay.current, canvas.current, cardId(card), reduce, () => {
        if (!wasDone.current) cb.current();
      });
      if (wasDone.current) session.peelOpen();
    })();
    return () => {
      dead = true;
      session?.destroy();
    };
  }, [card]);

  return (
    <div className="aof-peel3d" ref={overlay}>
      <canvas ref={canvas} aria-label="リバーのカード。角をドラッグしてスクイーズ" />
      {done ? null : <span className="aof-peel__hint">角をドラッグしてスクイーズ</span>}
    </div>
  );
}

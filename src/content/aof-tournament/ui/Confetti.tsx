import { useMemo } from 'react';

const COLORS = ['#ffd23f', '#ff4d6d', '#3ddc97', '#4cc9f0', '#b388ff', '#ff9f1c'];

export function Confetti({ count = 90 }: { count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 1.6,
        dur: 2.4 + Math.random() * 2.4,
        color: COLORS[i % COLORS.length],
        rot: Math.random() * 360,
        w: 6 + Math.random() * 6,
        drift: (Math.random() - 0.5) * 120,
      })),
    [count],
  );
  return (
    <div className="aof-confetti" aria-hidden="true">
      {pieces.map((p, i) => (
        <i
          key={i}
          style={{
            left: `${p.left}%`,
            background: p.color,
            width: p.w,
            height: p.w * 1.6,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.dur}s`,
            ['--rot' as string]: `${p.rot}deg`,
            ['--drift' as string]: `${p.drift}px`,
          }}
        />
      ))}
    </div>
  );
}

import { useEffect, useRef } from 'react';
import { BAR_ORANGE_AT, BAR_RED_AT } from '../constants';
import { serverNow } from '../net/firebase';

/** 残り割合 f(1→0)に応じた色。100% 緑 → 50% 橙 → 20% 以下 赤(連続的に変化)。 */
export function barColor(f: number): string {
  const GREEN = 140;
  const ORANGE = 32;
  const RED = 2;
  let hue: number;
  if (f >= 1) hue = GREEN;
  else if (f >= BAR_ORANGE_AT) hue = ORANGE + ((f - BAR_ORANGE_AT) / (1 - BAR_ORANGE_AT)) * (GREEN - ORANGE);
  else if (f > BAR_RED_AT) hue = RED + ((f - BAR_RED_AT) / (BAR_ORANGE_AT - BAR_RED_AT)) * (ORANGE - RED);
  else hue = RED;
  return `hsl(${hue} 90% 52%)`;
}

interface Props {
  start: number;
  deadline: number;
  label?: string;
}

export function TurnBar({ start, deadline, label }: Props) {
  const fill = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let raf = 0;
    const tick = () => {
      const total = Math.max(1, deadline - start);
      const left = Math.max(0, deadline - serverNow());
      const f = Math.min(1, left / total);
      if (fill.current) {
        fill.current.style.transform = `scaleX(${f})`;
        fill.current.style.background = barColor(f);
      }
      if (text.current) text.current.textContent = `${Math.ceil(left / 1000)}`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [start, deadline]);

  return (
    <div className="aof-turnbar" role="timer" aria-label="Time left">
      <div className="aof-turnbar__track">
        <div className="aof-turnbar__fill" ref={fill} />
      </div>
      <span className="aof-turnbar__text tnum">
        {label ? <em>{label}</em> : null}
        <span ref={text} />
      </span>
    </div>
  );
}

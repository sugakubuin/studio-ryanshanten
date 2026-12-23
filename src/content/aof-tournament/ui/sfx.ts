/** WebAudio で合成する効果音(音声ファイル不要)。最初のタップで unlock() する。 */
let ctx: AudioContext | null = null;
let muted = (() => {
  try {
    return localStorage.getItem('aof.muted') === '1';
  } catch {
    return false;
  }
})();
const listeners = new Set<() => void>();

export function isMuted(): boolean {
  return muted;
}
export function setMuted(v: boolean): void {
  muted = v;
  try {
    localStorage.setItem('aof.muted', v ? '1' : '0');
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}
export function subscribeMute(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** スマートフォンでは最初のタップで音声を有効にする。 */
export function unlockAudio(): void {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    /* 音声非対応 */
  }
}

interface Tone {
  f: number;
  t?: number;
  d: number;
  type?: OscillatorType;
  v?: number;
  slideTo?: number;
}

function play(tones: Tone[]): void {
  if (muted || !ctx || ctx.state !== 'running') return;
  const c = ctx;
  const t0 = c.currentTime;
  for (const tone of tones) {
    const o = c.createOscillator();
    const g = c.createGain();
    const s = t0 + (tone.t ?? 0);
    o.type = tone.type ?? 'sine';
    o.frequency.setValueAtTime(tone.f, s);
    if (tone.slideTo) o.frequency.exponentialRampToValueAtTime(tone.slideTo, s + tone.d);
    const v = tone.v ?? 0.12;
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(v, s + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, s + tone.d);
    o.connect(g).connect(c.destination);
    o.start(s);
    o.stop(s + tone.d + 0.02);
  }
}

const N = { C5: 523, E5: 659, G5: 784, C6: 1047, E6: 1319, A4: 440, D5: 587, F5: 698, A5: 880 };

export const sfx = {
  turn: () => play([{ f: N.E5, d: 0.12, type: 'triangle' }, { f: N.A5, t: 0.1, d: 0.2, type: 'triangle' }]),
  warn: () => play([{ f: 880, d: 0.08, type: 'square', v: 0.07 }]),
  deal: () => play([0, 0.07, 0.14, 0.21].map((t) => ({ f: 1800, t, d: 0.05, type: 'square' as const, v: 0.03, slideTo: 900 }))),
  fold: () => play([{ f: 300, d: 0.2, type: 'sawtooth', v: 0.05, slideTo: 120 }]),
  allin: () =>
    play([
      { f: 110, d: 0.5, type: 'sawtooth', v: 0.14, slideTo: 55 },
      { f: N.C5, t: 0.05, d: 0.25, type: 'square', v: 0.07 },
      { f: N.G5, t: 0.12, d: 0.3, type: 'square', v: 0.07 },
      { f: N.C6, t: 0.2, d: 0.4, type: 'square', v: 0.07 },
    ]),
  flip: () => play([{ f: 700, d: 0.09, type: 'triangle', v: 0.09, slideTo: 1200 }]),
  board: () => play([{ f: 500, d: 0.08, type: 'triangle', v: 0.1, slideTo: 900 }, { f: 900, t: 0.07, d: 0.1, type: 'triangle', v: 0.06 }]),
  reversal: () =>
    play([
      { f: N.A4, d: 0.12, type: 'square', v: 0.07 },
      { f: N.D5, t: 0.1, d: 0.12, type: 'square', v: 0.07 },
      { f: N.A5, t: 0.2, d: 0.3, type: 'square', v: 0.08 },
    ]),
  win: () =>
    play([N.C5, N.E5, N.G5, N.C6].map((f, i) => ({ f, t: i * 0.09, d: 0.25, type: 'triangle' as const, v: 0.13 }))),
  bust: () => play([{ f: 330, d: 0.3, type: 'sawtooth', v: 0.08, slideTo: 90 }, { f: 220, t: 0.25, d: 0.5, type: 'sawtooth', v: 0.08, slideTo: 60 }]),
  champion: () =>
    play([
      ...[N.C5, N.E5, N.G5, N.C6, N.G5, N.C6, N.E6].map((f, i) => ({ f, t: i * 0.13, d: 0.3, type: 'triangle' as const, v: 0.14 })),
      { f: N.C6, t: 0.95, d: 1.2, type: 'square', v: 0.08 },
      { f: N.E6, t: 0.95, d: 1.2, type: 'square', v: 0.06 },
      { f: N.G5, t: 0.95, d: 1.2, type: 'square', v: 0.06 },
    ]),
  click: () => play([{ f: 600, d: 0.04, type: 'triangle', v: 0.06 }]),
};

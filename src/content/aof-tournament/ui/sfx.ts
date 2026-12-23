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

const ARP = (notes: number[], step: number, d: number, v = 0.1, type: OscillatorType = 'triangle'): Tone[] =>
  notes.map((f, i) => ({ f, t: i * step, d, type, v }));
const CHORD = (notes: number[], t: number, d: number, v = 0.07): Tone[] =>
  notes.map((f) => ({ f, t, d, type: 'triangle' as const, v }));

/** ヒット演出の効果音(耳に刺さる低音のノコギリ波は使わない) */
export function playFx(kind: string): void {
  switch (kind) {
    case 'pair': return play(ARP([N.E5, N.A5], 0.08, 0.2));
    case 'twopair': return play(ARP([N.E5, N.G5, N.C6], 0.08, 0.22));
    case 'trips': return play([...ARP([N.C5, N.E5, N.G5, N.C6], 0.07, 0.25), { f: 98, d: 0.35, type: 'sine', v: 0.14 }]);
    case 'set': return play([{ f: 82, d: 0.5, type: 'sine', v: 0.2, slideTo: 60 }, ...ARP([N.C5, N.E5, N.G5, N.C6, N.E6], 0.07, 0.3, 0.11)]);
    case 'straight': return play(ARP([N.C5, N.D5, N.E5, N.F5, N.G5, N.A5, N.C6, N.E6], 0.055, 0.18, 0.09));
    case 'flush': return play(ARP([N.E6, N.C6, N.G5, N.E6, N.C6, N.G5, 1568, 2093], 0.07, 0.4, 0.06, 'sine'));
    case 'fullhouse': return play([...ARP([N.C5, N.E5, N.G5, N.C6], 0.1, 0.4, 0.11), ...CHORD([N.C5, N.E5, N.G5, N.C6], 0.45, 0.9)]);
    case 'quads': return play([{ f: 70, d: 0.7, type: 'sine', v: 0.25, slideTo: 45 }, ...CHORD([N.C5, N.E5, N.G5, N.C6], 0.05, 1.1, 0.1), ...CHORD([N.G5, N.C6, N.E6], 0.5, 1.2, 0.08)]);
    case 'straightflush': case 'royal': return play([
      { f: 70, d: 0.8, type: 'sine', v: 0.25, slideTo: 45 },
      ...ARP([N.C5, N.E5, N.G5, N.C6, N.E6, 1568, 2093], 0.09, 0.4, 0.1),
      ...CHORD([N.C6, N.E6, 1568], 0.8, 1.6, 0.09),
      ...(kind === 'royal' ? CHORD([N.C5, N.G5, N.C6, 2093], 1.6, 1.8, 0.08) : []),
    ]);
  }
}

export const sfx = {
  fx: playFx,
  turn: () => play([{ f: N.E5, d: 0.12, type: 'triangle' }, { f: N.A5, t: 0.1, d: 0.2, type: 'triangle' }]),
  warn: () => play([{ f: 880, d: 0.08, type: 'sine', v: 0.08 }]),
  deal: () => play([0, 0.07, 0.14, 0.21].map((t) => ({ f: 1800, t, d: 0.05, type: 'square' as const, v: 0.03, slideTo: 900 }))),
  fold: () => play([{ f: 520, d: 0.12, type: 'sine', v: 0.06, slideTo: 380 }]),
  allin: () =>
    play([
      { f: N.C5, d: 0.18, type: 'triangle', v: 0.1 },
      { f: N.E5, t: 0.07, d: 0.2, type: 'triangle', v: 0.1 },
      { f: N.G5, t: 0.14, d: 0.22, type: 'triangle', v: 0.1 },
      { f: N.C6, t: 0.21, d: 0.35, type: 'triangle', v: 0.11 },
    ]),
  flip: () => play([{ f: 700, d: 0.09, type: 'triangle', v: 0.09, slideTo: 1200 }]),
  board: () => play([{ f: 500, d: 0.08, type: 'triangle', v: 0.1, slideTo: 900 }, { f: 900, t: 0.07, d: 0.1, type: 'triangle', v: 0.06 }]),
  reversal: () =>
    play([
      { f: N.A4, d: 0.12, type: 'triangle', v: 0.08 },
      { f: N.D5, t: 0.1, d: 0.12, type: 'triangle', v: 0.08 },
      { f: N.A5, t: 0.2, d: 0.3, type: 'triangle', v: 0.09 },
    ]),
  win: () =>
    play([N.C5, N.E5, N.G5, N.C6].map((f, i) => ({ f, t: i * 0.09, d: 0.25, type: 'triangle' as const, v: 0.13 }))),
  bust: () => play([{ f: 440, d: 0.25, type: 'sine', v: 0.08, slideTo: 330 }, { f: 330, t: 0.22, d: 0.4, type: 'sine', v: 0.07, slideTo: 247 }]),
  champion: () =>
    play([
      ...[N.C5, N.E5, N.G5, N.C6, N.G5, N.C6, N.E6].map((f, i) => ({ f, t: i * 0.13, d: 0.3, type: 'triangle' as const, v: 0.14 })),
      { f: N.C6, t: 0.95, d: 1.2, type: 'triangle', v: 0.09 },
      { f: N.E6, t: 0.95, d: 1.2, type: 'triangle', v: 0.06 },
      { f: N.G5, t: 0.95, d: 1.2, type: 'triangle', v: 0.06 },
    ]),
  click: () => play([{ f: 600, d: 0.04, type: 'triangle', v: 0.06 }]),
};

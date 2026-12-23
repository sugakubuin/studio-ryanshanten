export const RANKS = '23456789TJQKA';
export const SUITS = 'shdc';

export function makeDeck(): string[] {
  const deck: string[] = [];
  for (const r of RANKS) for (const s of SUITS) deck.push(r + s);
  return deck;
}

export type Rng = (maxExclusive: number) => number;

/** crypto.getRandomValues による一様乱数(剰余バイアスなし) */
export const cryptoInt: Rng = (max) => {
  if (max <= 1) return 0;
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x100000000 / max) * max;
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
};

export function shuffle<T>(items: readonly T[], rng: Rng = cryptoInt): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function cardId(c: string): number {
  return RANKS.indexOf(c[0]) * 4 + SUITS.indexOf(c[1]);
}
export function idCard(id: number): string {
  return RANKS[id >> 2] + SUITS[id & 3];
}
export function rankOf(c: string): number {
  return RANKS.indexOf(c[0]);
}
export function suitOf(c: string): string {
  return c[1];
}

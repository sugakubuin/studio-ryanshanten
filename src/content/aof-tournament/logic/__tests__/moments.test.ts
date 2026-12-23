import { describe, expect, it } from 'vitest';
import { detectMoments, fxWaitMs } from '../moments';

const d = (shown: Record<string, string[]>, prev: string[], board: string[]) =>
  detectMoments({ shown, prevBoard: prev, board });

describe('moments', () => {
  it('pair hit, not for pocket pairs', () => {
    expect(d({ A: ['As', 'Kd'] }, [], ['Ah', '7c', '2d'])).toEqual([{ kind: 'pair', uid: 'A' }]);
    expect(d({ A: ['As', 'Ad'] }, [], ['9h', '7c', '2d'])).toEqual([]);
  });
  it('set vs trips', () => {
    expect(d({ A: ['7s', '7d'] }, [], ['7h', '4c', '2d'])[0].kind).toBe('set');
    expect(d({ A: ['7s', 'Kd'] }, ['7c', '7h', '2d'], ['7c', '7h', '2d', '7d'])[0].kind).toBe('quads');
    expect(d({ A: ['7s', 'Kd'] }, [], ['7h', '7c', '2d'])[0].kind).toBe('trips');
  });
  it('board-only hands are not hits', () => {
    expect(d({ A: ['2s', '3d'] }, ['9h', '9c', '9d'], ['9h', '9c', '9d', 'Ks'])).toEqual([]);
  });
  it('straight, flush, full house, straight flush, royal', () => {
    expect(d({ A: ['8s', '9d'] }, [], ['5h', '6c', '7d'])[0].kind).toBe('straight');
    expect(d({ A: ['As', '9s'] }, [], ['5s', '6s', '7s'])[0].kind).toBe('flush');
    expect(d({ A: ['As', 'Ad'] }, ['Ah', '7c', '2d'], ['Ah', '7c', '2d', '7d'])[0].kind).toBe('fullhouse');
    expect(d({ A: ['8s', '9s'] }, [], ['5s', '6s', '7s'])[0].kind).toBe('straightflush');
    expect(d({ A: ['As', 'Ks'] }, [], ['Qs', 'Js', 'Ts'])[0].kind).toBe('royal');
  });
  it('wait time grows only when there is an effect', () => {
    expect(fxWaitMs([], 1500)).toBe(1500);
    expect(fxWaitMs([{ kind: 'quads', uid: 'A' }], 1500)).toBeGreaterThan(2500);
  });
});

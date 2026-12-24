import { createContext } from 'react';
import { submitAction, submitShowFold, submitSqueezeDone } from '../net/tableApi';
import { useHandRecords, useMyHoles, useSqueezeCard } from '../net/hooks';
import type { HandRecord, Uid } from '../types';

/** Game が使う Firebase 依存の入出力。 */
export interface GameIO {
  useMyHoles(key: string, uid: Uid, gameId: string): Record<string, string[]>;
  useSqueezeCard(key: string, uid: Uid, gameId: string, handNo: number, enabled: boolean): string | null;
  useHandRecords(key: string, gameId: string, enabled: boolean): HandRecord[];
  submitAction(key: string, uid: Uid, gameId: string, handNo: number, turn: number, type: 'fold' | 'allin'): void;
  submitSqueezeDone(key: string, uid: Uid, gameId: string, handNo: number): void;
  submitShowFold(key: string, uid: Uid, gameId: string, handNo: number): void;
}

export const firebaseIO: GameIO = {
  useMyHoles,
  useSqueezeCard,
  useHandRecords,
  submitAction: (...a) => void submitAction(...a),
  submitSqueezeDone: (...a) => void submitSqueezeDone(...a),
  submitShowFold: (...a) => void submitShowFold(...a),
};

export const IOContext = createContext<GameIO>(firebaseIO);

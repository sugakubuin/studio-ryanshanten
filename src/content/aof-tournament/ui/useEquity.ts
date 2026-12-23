import { useEffect, useRef, useState } from 'react';
import { computeEquity } from '../logic/equity';

interface Reply {
  id: number;
  equity: number[];
}

/** 仕様 8.5: 勝率は Web Worker で計算し、画面が固まらないようにする。 */
export function useEquity(holes: string[][] | null, board: string[]): number[] | null {
  const [equity, setEquity] = useState<number[] | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const idRef = useRef(0);
  const key = holes ? JSON.stringify([holes, board]) : '';

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!holes || holes.length < 2) {
      setEquity(null);
      return;
    }
    const id = ++idRef.current;
    const fallback = () => {
      setTimeout(() => {
        if (id === idRef.current) setEquity(computeEquity({ holes, board }));
      }, 0);
    };
    try {
      if (!workerRef.current) {
        workerRef.current = new Worker(new URL('../workers/equity.worker.ts', import.meta.url), { type: 'module' });
      }
      const w = workerRef.current;
      w.onmessage = (e: MessageEvent<Reply>) => {
        if (e.data.id === idRef.current) setEquity(e.data.equity);
      };
      w.onerror = () => {
        w.terminate();
        workerRef.current = null;
        fallback();
      };
      w.postMessage({ id, holes, board });
    } catch {
      fallback();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return holes && holes.length >= 2 ? equity : null;
}

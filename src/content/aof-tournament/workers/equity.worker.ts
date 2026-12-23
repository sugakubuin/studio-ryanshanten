import { computeEquity } from '../logic/equity';

interface Req {
  id: number;
  holes: string[][];
  board: string[];
}

self.onmessage = (e: MessageEvent<Req>) => {
  const { id, holes, board } = e.data;
  const equity = computeEquity({ holes, board });
  (self as unknown as Worker).postMessage({ id, equity });
};

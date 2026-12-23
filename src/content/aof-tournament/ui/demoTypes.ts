export type DemoScreen =
  | { t: 'game'; bots: number }
  | { t: 'gallery' }
  | { t: 'flow'; role: 'host' | 'guest' }
  | { t: 'result' };

/** URL の ?demo= / ?fx=1 / ?flow= / ?result=1 から開く画面(動作確認用) */
export function demoFromUrl(): DemoScreen | null {
  const q = new URLSearchParams(window.location.search);
  const bots = Number(q.get('demo'));
  if (bots >= 1 && bots <= 5) return { t: 'game', bots };
  if (q.get('fx') === '1') return { t: 'gallery' };
  const flow = q.get('flow');
  if (flow === 'host' || flow === 'guest') return { t: 'flow', role: flow };
  if (q.get('result') === '1') return { t: 'result' };
  return null;
}

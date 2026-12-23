import { useEffect, useMemo, useState } from 'react';
import { LocalSim } from '../net/localSim';
import { Game } from './Game';
import { IOContext, type GameIO } from './io';

function useSim(sim: LocalSim) {
  const [, setTick] = useState(0);
  useEffect(() => sim.subscribe(() => setTick((t) => t + 1)), [sim]);
}

/** Firebase なしで画面・演出・進行を確認するデモ(ボット対戦)。 */
export function Demo({ bots, onExit }: { bots: number; onExit: () => void }) {
  const [round, setRound] = useState(0);
  const sim = useMemo(() => new LocalSim(bots), [bots, round]);
  useEffect(() => {
    sim.auto = new URLSearchParams(window.location.search).get('auto') === '1';
    sim.forceSqueeze = new URLSearchParams(window.location.search).get('sq') === '1';
    sim.start();
    return () => sim.stop();
  }, [sim]);
  useSim(sim);

  const io: GameIO = useMemo(
    () => ({
      useMyHoles: () => sim.myHoles,
      useSqueezeCard: (_k, _u, _g, handNo, enabled) =>
        enabled && sim.squeeze?.handNo === handNo ? sim.squeeze.card : null,
      useHandRecords: () => sim.records,
      submitAction: (_k, _u, _g, handNo, turn, type) => sim.humanAction(handNo, turn, type),
      submitSqueezeDone: (_k, _u, _g, handNo) => sim.humanSqueezeDone(handNo),
    }),
    [sim],
  );

  const table = sim.getTable();
  const [showEnd, setShowEnd] = useState(false);
  useEffect(() => {
    setShowEnd(false);
    if (table.status !== 'finished') return;
    const t = setTimeout(() => setShowEnd(true), 5500);
    return () => clearTimeout(t);
  }, [table.status, sim]);

  return (
    <IOContext.Provider value={io}>
      <Game tableKey="DEMO" uid={sim.me} table={table} online={new Set(Object.keys(table.players))} presenceReady />
      <div className="aof-demo-badge">オフラインデモ · Firebase は使いません</div>
      {showEnd ? (
        <div className="aof-overlay">
          <b>デモ終了</b>
          <button type="button" className="aof-btn aof-btn--primary" onClick={() => setRound((r) => r + 1)}>
            もう一度
          </button>
          <button type="button" className="aof-link" onClick={onExit}>
            戻る
          </button>
        </div>
      ) : null}
      {!showEnd ? (
        <button type="button" className="aof-demo-exit" onClick={onExit}>
          デモを終了
        </button>
      ) : null}
    </IOContext.Provider>
  );
}

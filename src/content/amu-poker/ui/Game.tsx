import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { computeEquity } from '../../aof-tournament/logic/equity';
import { describe as describeHand, evaluate } from '../../aof-tournament/logic/evaluate';
import { myWinningRivers } from '../../aof-tournament/logic/squeeze';
import { useSqueezeCard } from '../../aof-tournament/net/hooks';
import { submitSqueezeDone } from '../../aof-tournament/net/tableApi';
import { Card } from '../../aof-tournament/ui/Card';
import { PeelCard } from '../../aof-tournament/ui/PeelCard';
import { Confetti } from '../../aof-tournament/ui/Confetti';
import { Dialog } from '../../aof-tournament/ui/Dialog';
import { FX_SHAKE, MomentFx } from '../../aof-tournament/ui/MomentFx';
import { serverNow } from '../../aof-tournament/net/firebase';
import type { MomentItem, MomentKind } from '../../aof-tournament/types';
import { isMuted, setMuted, sfx, subscribeMute } from '../../aof-tournament/ui/sfx';
import { TurnBar } from '../../aof-tournament/ui/TurnBar';
import { ANTE, MIN_PLAYERS, STACK_CAP, START_STACK, TOPUP_BELOW, UNIT } from '../constants';
import { useMyAction, useMyHoles } from '../net/hooks';
import { analyzeBoardRivers } from '../logic/squeeze';
import { submitChoice, submitTopup } from '../net/tableApi';
import { netOf, unpackBoard, type AmuHand, type AmuPlayer, type AmuTable } from '../types';
import { signed, Standings } from './Standings';

interface Props {
  tableKey: string;
  uid: string;
  table: AmuTable;
  online: Set<string>;
  presenceReady: boolean;
  /** メニュー(順位表)に出す、Table を抜けるボタン */
  menuExtra?: ReactNode;
}

const fmt = (n: number) => n.toLocaleString('en-US');
/** ボード名。2 ボードのときは中段がない */
const boardName = (i: number, count: number) => (count <= 2 ? ['上段', '下段'] : ['上段', '中段', '下段'])[i] ?? '';
/** ヒットしたプレイヤーのボックスから出る衝撃波の色 */
const SHOCK_COLOR: Record<MomentKind, string> = {
  pair: '#ffd23f', twopair: '#ff9f1c', trips: '#3ddc97', set: '#ff3b5c', straight: '#35c8ff',
  flush: '#9d6bff', fullhouse: '#ffd23f', quads: '#ffffff', straightflush: '#ff3b5c', royal: '#ffe27a',
};
const SHOCK_RINGS: Partial<Record<MomentKind, number>> = { set: 3, fullhouse: 3, quads: 4, straightflush: 4, royal: 5 };
const pctText = (e: number) => (e >= 0.9995 ? '100%' : `${(e * 100).toFixed(1)}%`);
/** 役名は「Pair of Kings」のように、カンマの前までを短く出す */
const shortHand = (s: string) => s.split(',')[0];

function useMuted(): boolean {
  return useSyncExternalStore(subscribeMute, isMuted, isMuted);
}

export function Game({ tableKey, uid, table, online, presenceReady, menuExtra }: Props) {
  const hand = table.hand;
  const muted = useMuted();
  const players = useMemo(
    () => Object.values(table.players).filter((p) => p.name).sort((a, b) => a.seat - b.seat),
    [table.players],
  );
  const me = table.players[uid];
  const myHoles = useMyHoles(tableKey, uid, table.gameId);
  const myAction = useMyAction(tableKey, uid);
  const [draft, setDraft] = useState<number | null>(null);
  const [showStand, setShowStand] = useState(false);
  const [showTopup, setShowTopup] = useState(false);
  const sendTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gameRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<(HTMLElement | null)[]>([]);
  const [fxLive, setFxLive] = useState<{ id: string; items: MomentItem[] } | null>(null);
  const seenFx = useRef('');
  const [scoopOn, setScoopOn] = useState<number | null>(null);
  const [sqDone, setSqDone] = useState<number | null>(null);

  const handNo = hand?.no ?? 0;
  const boards = useMemo(() => (hand ? hand.boards.map(unpackBoard) : []), [hand]);
  const inHand = !!hand && hand.order.includes(uid);
  const myHole = hand ? myHoles[String(hand.no)] : undefined;
  const mine = myAction.choice && myAction.choice.gameId === table.gameId && myAction.choice.handNo === handNo ? myAction.choice : null;
  const confirmed = !!hand?.confirmed[uid] || !!mine?.final;
  const choosing = hand?.stage === 'choice' && inHand && !confirmed;
  const sel = confirmed ? (hand?.choices?.[uid] ?? mine?.board ?? draft) : draft;

  // ---- 勝率と、争っているポットの大きさ(公開後) ----
  const odds = useMemo(() => {
    const out: Record<string, { eq: number; pot: number; sole?: boolean }> = {};
    // 全員のハンドの公開が終わってから出す(途中だと、勝率が実際と違ってしまう)
    if (!hand || !hand.choices || !hand.shown || !hand.revealDone) return out;
    const used = new Set(Object.values(hand.choices)).size;
    const pot = used > 0 ? Math.floor(hand.pot / used / UNIT) * UNIT : 0;
    const allHoles = hand.order.flatMap((u) => hand.shown![u] ?? []);
    boards.forEach((cards, i) => {
      const group = hand.order.filter((u) => hand.choices![u] === i);
      if (group.length === 0) return;
      if (group.length === 1) {
        out[group[0]] = { eq: 1, pot, sole: true };
        return;
      }
      const mineHoles = group.flatMap((u) => hand.shown![u]);
      const dead = [...boards.filter((_, k) => k !== i).flat(), ...allHoles.filter((c) => !mineHoles.includes(c))];
      const eq = computeEquity({ holes: group.map((u) => hand.shown![u]), board: cards, dead });
      group.forEach((u, k) => (out[u] = { eq: eq[k], pot }));
    });
    return out;
  }, [hand, boards]);

  // ---- スクイーズ(リバー次第で勝者が変わるボードを選んだ人だけ) ----
  const sqBoard = hand?.stage === 'squeeze' ? hand.squeeze?.who[uid] : undefined;
  const squeezeCard = useSqueezeCard(tableKey, uid, table.gameId, handNo, sqBoard !== undefined);
  const sq = useMemo(() => {
    if (!hand || !hand.squeeze || sqBoard === undefined || !hand.shown) return null;
    const who = hand.squeeze.who;
    const group = players.map((p) => p.uid).filter((u) => who[u] === sqBoard && hand.shown![u]);
    const shown = Object.fromEntries(group.map((u) => [u, hand.shown![u]]));
    const board = boards[sqBoard] ?? [];
    const allHoles = hand.order.flatMap((u) => hand.shown![u] ?? []);
    const others = [...boards.filter((_, k) => k !== sqBoard).flat(), ...allHoles.filter((c) => !group.some((u) => shown[u].includes(c)))];
    const outcomes = analyzeBoardRivers(shown, board, [...others, ...group.flatMap((u) => shown[u])]);
    const rivers = myWinningRivers(outcomes, [{ eligible: group }], uid)[0] ?? null;
    const eq = computeEquity({ holes: group.map((u) => shown[u]), board, dead: others });
    return { group, shown, board, rivers, eq };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hand?.stage === 'squeeze' ? handNo : 0, sqBoard, players.length]);
  // スクイーズ用のカード画像は、ゲーム開始時に先読みしておく
  useEffect(() => {
    void import('../../aof-tournament/ui/squeeze/cardArt');
  }, []);

  // 新しいハンドが始まったら、仮 Choice を戻す
  useEffect(() => setDraft(null), [handNo]);

  // ---- sound ----
  const prevStage = useRef<string>('');
  useEffect(() => {
    const key = `${handNo}:${hand?.stage ?? ''}`;
    if (prevStage.current === key) return;
    prevStage.current = key;
    if (!hand) return;
    if (hand.stage === 'choice') sfx.deal();
    else if (hand.stage === 'result') {
      const got = (hand.payouts?.[uid] ?? 0) - ANTE;
      if (inHand && got > 0) sfx.win();
      else if (inHand && got < 0) sfx.fold();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handNo, hand?.stage]);

  // フロップでハンドが 1 人ずつ公開されるたびに鳴らす
  const shownCount = hand?.shown ? Object.keys(hand.shown).length : 0;
  const prevShown = useRef(0);
  useEffect(() => {
    if (shownCount > prevShown.current) sfx.flip();
    prevShown.current = shownCount;
  }, [shownCount]);

  // ターン・リバーは 1 枚ずつ開くので、カードが増えるたびに鳴らす
  const cardCount = boards.reduce((a, b) => a + b.length, 0);
  const prevCards = useRef(0);
  useEffect(() => {
    if (hand && (hand.stage === 'turn' || hand.stage === 'river') && cardCount > prevCards.current) sfx.board();
    prevCards.current = cardCount;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cardCount]);

  // ヒット演出(新しいものだけ。再読み込み直後の古いものは出さない)
  const fxId = hand?.fx?.id ?? '';
  useEffect(() => {
    const fx = hand?.fx;
    if (!fx || fx.id === seenFx.current) return;
    seenFx.current = fx.id;
    if (serverNow() - fx.at > 1500) return;
    setFxLive({ id: fx.id, items: fx.items });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fxId]);

  // スクープの演出(数秒で消す)
  const scoopUid = hand?.stage === 'result' ? hand.scoop : null;
  useEffect(() => {
    if (!scoopUid) return setScoopOn(null);
    if (serverNow() - (hand?.stageAt ?? 0) > 2000) return;
    setScoopOn(handNo);
    sfx.champion();
    const t = setTimeout(() => setScoopOn(null), 4200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scoopUid, handNo]);

  /** ヒットした人が選んだボードの行の位置(ゲーム画面に対する %) */
  const anchorOf = (u: string) => {
    const gr = gameRef.current?.getBoundingClientRect();
    const row = hand?.choices?.[u] !== undefined ? rowRefs.current[hand.choices[u]] : null;
    if (!gr || !row || gr.height === 0) return { left: 50, top: 40 };
    const rr = row.getBoundingClientRect();
    return { left: 50, top: ((rr.top + rr.height / 2 - gr.top) / gr.height) * 100 };
  };

  const pick = (i: number) => {
    if (!choosing) return;
    setDraft(i);
    if (sendTimer.current) clearTimeout(sendTimer.current);
    // 仮 Choice は、タップが落ち着いてから送る(書き込みを減らす)
    sendTimer.current = setTimeout(() => void submitChoice(tableKey, uid, table.gameId, handNo, i, false), 350);
  };
  const confirm = () => {
    if (!choosing || sel === null) return;
    if (sendTimer.current) clearTimeout(sendTimer.current);
    void submitChoice(tableKey, uid, table.gameId, handNo, sel, true);
  };
  useEffect(
    () => () => {
      if (sendTimer.current) clearTimeout(sendTimer.current);
    },
    [],
  );

  if (!me) return null;

  const hostOffline = presenceReady && table.hostId !== uid && !online.has(table.hostId);
  const canTopup = me.stack <= TOPUP_BELOW && me.stack < STACK_CAP;
  const pending =
    myAction.topup && myAction.topup.gameId === table.gameId && myAction.topup.seq > (me.topSeq ?? 0) ? myAction.topup.amount : 0;
  const eligible = players.filter((p) => (p.isBot || online.has(p.uid)) && p.stack >= ANTE).length;

  // ---- 自分の役(選んだボードの、見えているカードで) ----
  let myStrength: string | null = null;
  if (hand && myHole && sel !== null && boards[sel]) {
    myStrength = describeHand(evaluate([...myHole, ...boards[sel]]));
  }
  const revealed = !!hand && hand.stage !== 'choice';
  const delta = hand?.stage === 'result' && inHand ? (hand.payouts?.[uid] ?? 0) - ANTE : null;

  return (
    <div className={`aof-game amu-game ${fxLive ? `is-shake-${FX_SHAKE[fxLive.items[0].kind] ?? 'none'}` : ''}`} ref={gameRef}>
      <header className="aof-hud">
        <div className="aof-hud__main">
          <b className="tnum">Hand #{handNo || '-'}</b>
        </div>
        <div className="aof-hud__sub tnum">
          Ante {fmt(ANTE)} · <b>{fmt(me.stack)}</b> pt ({signed(netOf(me, START_STACK))})
        </div>
        <div className="aof-hud__btns">
          {canTopup ? (
            <button type="button" className="aof-icon-btn amu-topup-btn" onClick={() => setShowTopup(true)} aria-label="チップを追加">
              +
            </button>
          ) : null}
          <button type="button" className="aof-icon-btn" onClick={() => setShowStand(true)} aria-label="Standings">
            ☰
          </button>
          <button type="button" className="aof-icon-btn" onClick={() => setMuted(!muted)} aria-label={muted ? 'ミュート解除' : 'ミュート'} aria-pressed={muted}>
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      {hand?.stage === 'squeeze' && hand.squeeze && sqBoard === undefined ? (
        <TurnBar start={hand.stageAt} deadline={hand.squeeze.deadline} label="スクイーズ中" />
      ) : hand?.stage === 'choice' && hand.deadline ? (
        <TurnBar start={hand.stageAt} deadline={hand.deadline} label={confirmed ? '確定済み' : inHand ? 'ボードを選択' : '観戦中'} />
      ) : (
        <div className="aof-turnbar aof-turnbar--idle" />
      )}

      {hand ? (
        <div className="amu-pot tnum">
          <span>POT</span>
          <b key={hand.pot}>{fmt(hand.pot)}</b>
          {hand.stage === 'turn' || hand.stage === 'river' ? (
            <em key={`${hand.stage}${hand.focus}`}>
              {hand.focus !== undefined ? boardName(hand.focus, hand.boardCount) : ''} {hand.stage === 'turn' ? 'TURN' : 'RIVER'}
            </em>
          ) : hand.stage === 'reveal' ? (
            <em>FLOP</em>
          ) : hand.stage === 'squeeze' ? (
            <em>SQUEEZE</em>
          ) : null}
        </div>
      ) : null}

      <div className="amu-boards" key={`b${handNo}`}>
        {hand ? (
          boards.map((cards, i) => {
            const res = hand.results?.[i];
            const chosenBy = hand.stage === 'choice' ? [] : hand.order.filter((u) => hand.choices?.[u] === i);
            const win = !!res && res.winners.length > 0;
            return (
              <button
                key={i}
                type="button"
                ref={(el) => {
                  rowRefs.current[i] = el;
                }}
                className={[
                  'amu-board',
                  (hand.stage === 'turn' || hand.stage === 'river') && hand.focus === i ? 'is-focus' : '',
                  sel === i && inHand ? 'is-sel' : '',
                  sel === i && confirmed ? 'is-locked' : '',
                  win ? 'is-win' : '',
                  hand.stage === 'result' && chosenBy.length === 0 ? 'is-empty' : '',
                  choosing ? 'is-pickable' : '',
                ].join(' ')}
                onClick={() => pick(i)}
                aria-pressed={sel === i}
                aria-label={boardName(i, hand.boardCount)}
              >
                <span className="amu-board__tag">{boardName(i, hand.boardCount)}</span>
                <span className="amu-board__cards">
                  {[0, 1, 2, 3, 4].map((k) =>
                    cards[k] ? (
                      <Card key={`${handNo}-${i}-${cards[k]}`} card={cards[k]} size="sm" flip className="amu-bc" />
                    ) : (
                      <Card key={k} size="sm" className="amu-bc amu-bc--down" />
                    ),
                  )}
                </span>
                <span className="amu-board__side">
                  {sel === i && inHand && hand.stage === 'choice' ? (confirmed ? 'LOCKED' : 'SELECT') : ''}
                </span>
                {chosenBy.length > 0 ? (
                  <span className="amu-board__who">
                    {chosenBy.map((u) => {
                      const w = !!res?.winners.includes(u);
                      const got = hand.stage === 'result' ? (hand.payouts?.[u] ?? 0) : 0;
                      return (
                        <i key={u} className={w ? 'is-w' : ''}>
                          {hand.names[u]}
                          {res?.hands[u] && hand.stage === 'result' ? ` · ${shortHand(res.hands[u])}` : ''}
                          {w && hand.stage === 'result' && res && res.chosenBy.length === 1 ? ' · 独占' : ''}
                          {w && hand.stage === 'result' && got > 0 ? ` +${fmt(got)}` : ''}
                        </i>
                      );
                    })}
                  </span>
                ) : null}
              </button>
            );
          })
        ) : (
          <p className="aof-waiting">配札を待っています…</p>
        )}
      </div>

      <ul className="amu-players">
        {players.map((p) => (
          <PlayerCell
            key={p.uid}
            p={p}
            uid={uid}
            hand={hand}
            online={online}
            presenceReady={presenceReady}
            odds={odds[p.uid]}
            hit={fxLive?.items.find((m) => m.uid === p.uid)?.kind}
            hitId={fxLive?.id}
          />
        ))}
      </ul>

      <div className="amu-mine">
        <div className="amu-mine__cards" key={`mine-${handNo}`}>
          {inHand && myHole ? (
            myHole.map((c, i) => <Card key={c} card={c} size="mine" className={`deal-me d${i}`} />)
          ) : (
            <span className="aof-note">{me.stack < ANTE ? '持ち点が足りません。+ でチップを追加できます' : '次の Hand から参加します'}</span>
          )}
        </div>
        <div className="amu-mine__side">
          {delta !== null ? (
            <b className={`amu-delta tnum ${delta > 0 ? 'is-up' : delta < 0 ? 'is-down' : ''}`} key={`d${handNo}`}>
              {signed(delta)}
            </b>
          ) : myStrength ? (
            <p className="aof-mine__strength">
              {sel !== null && hand ? `${boardName(sel, hand.boardCount)}: ` : ''}
              {myStrength}
            </p>
          ) : null}
          {inHand && hand?.stage === 'choice' ? (
            <button type="button" className="aof-btn aof-btn--go amu-confirm" disabled={confirmed || sel === null} onClick={confirm}>
              {confirmed ? 'LOCKED ✓' : 'LOCK'}
            </button>
          ) : revealed && inHand && sel !== null ? (
            <span className="aof-note">{boardName(sel, hand.boardCount)}</span>
          ) : null}
        </div>
      </div>

      {fxLive ? (
        <MomentFx
          key={fxLive.id}
          items={fxLive.items}
          anchor={anchorOf}
          name={(u) => hand?.names[u] ?? ''}
          onEnd={() => setFxLive(null)}
        />
      ) : null}
      {scoopOn !== null && hand?.scoop ? (
        <div className="amu-scoop" key={`scoop${scoopOn}`} aria-live="polite">
          <Confetti count={130} />
          <div className="amu-scoop__body">
            <b>SCOOP!</b>
            <span>{hand.names[hand.scoop]}</span>
            <em className="tnum">+{fmt(hand.pot)}</em>
          </div>
        </div>
      ) : null}

      {table.phase === 'paused' ? (
        <div className="aof-overlay" role="status">
          <b>ゲームを中断しています</b>
          <span>
            {MIN_PLAYERS} 人以上そろうと再開します(現在 {eligible} 人)
          </span>
        </div>
      ) : null}
      {hostOffline ? (
        <div className="aof-overlay" role="status">
          <b>ホストを待っています</b>
          <span>ホストが戻るまでゲームは一時停止します。</span>
        </div>
      ) : null}

      {hand?.stage === 'squeeze' && hand.squeeze && sq && sqBoard !== undefined ? (
        <div className="aof-squeeze" role="dialog" aria-label="リバーをスクイーズ">
          <div className="aof-squeeze__head">
            <b>
              THE RIVER · {boardName(sqBoard, hand.boardCount)}
            </b>
            <TurnBar start={hand.stageAt} deadline={hand.squeeze.deadline} />
          </div>
          <ul className="aof-squeeze__eq">
            {sq.group.map((u, i) => (
              <li key={u} className={u === uid ? 'is-me' : ''}>
                <span>{table.players[u]?.name ?? '?'}</span>
                <span className="aof-squeeze__hole">
                  {sq.shown[u].map((c) => (
                    <Card key={c} card={c} size="xs" />
                  ))}
                </span>
                <span className="aof-seat__eq tnum">
                  <i style={{ width: `${Math.round(sq.eq[i] * 100)}%` }} />
                  <b>{`${(sq.eq[i] * 100).toFixed(1)}%`}</b>
                </span>
                <span className="aof-squeeze__tick">{hand.squeeze!.done[u] ? '✓' : ''}</span>
              </li>
            ))}
          </ul>
          <div className="aof-squeeze__board" aria-label="Board">
            {sq.board.map((c) => (
              <Card key={c} card={c} size="sm" />
            ))}
            <span className="aof-board__slot aof-board__slot--sm" />
          </div>
          <div className="aof-squeeze__stage">
            {squeezeCard ? (
              <PeelCard
                card={squeezeCard}
                done={sqDone === handNo || !!hand.squeeze.done[uid]}
                onDone={() => {
                  setSqDone(handNo);
                  sfx.flip();
                  void submitSqueezeDone(tableKey, uid, table.gameId, handNo);
                }}
              />
            ) : (
              <Card size="xl" />
            )}
          </div>
          {sq.rivers ? (
            <div className="aof-squeeze__outs">
              <h4>
                {boardName(sqBoard, hand.boardCount)} <span className="tnum">リバー {sq.rivers.win.length + sq.rivers.chop.length + sq.rivers.lose.length} 通り</span>
              </h4>
              <OutsRow kind="win" label="Win" cards={sq.rivers.win} />
              <OutsRow kind="chop" label="Chop" cards={sq.rivers.chop} />
              <OutsRow kind="lose" label="Lose" cards={sq.rivers.lose} />
            </div>
          ) : null}
        </div>
      ) : null}

      {showStand ? <Standings players={players} uid={uid} onClose={() => setShowStand(false)} extra={menuExtra} /> : null}
      {showTopup ? (
        <TopupDialog
          me={me}
          pending={pending}
          inHand={!!hand && hand.stage !== 'result' && inHand}
          onClose={() => setShowTopup(false)}
          onSubmit={(amount) => {
            void submitTopup(tableKey, uid, table.gameId, amount);
            setShowTopup(false);
          }}
        />
      ) : null}
    </div>
  );
}

const OUTS_DETAIL_MAX = 15;
function OutsRow({ kind, label, cards }: { kind: 'win' | 'chop' | 'lose'; label: string; cards: string[] }) {
  return (
    <div>
      <span className={`aof-outs__label is-${kind}`}>
        {label} · {cards.length}
      </span>
      <span className="aof-outs__cards">
        {cards.length === 0 ? <em>なし</em> : cards.length <= OUTS_DETAIL_MAX ? cards.map((c) => <Card key={c} card={c} size="xs" />) : <em>{cards.length} 枚</em>}
      </span>
    </div>
  );
}

function PlayerCell({ p, uid, hand, online, presenceReady, odds, hit, hitId }: { p: AmuPlayer; uid: string; hand: AmuHand | null; online: Set<string>; presenceReady: boolean; odds?: { eq: number; pot: number; sole?: boolean }; hit?: MomentKind; hitId?: string }) {
  const inHand = !!hand && hand.order.includes(p.uid);
  const off = presenceReady && !p.isBot && !online.has(p.uid);
  const shown = hand?.shown?.[p.uid];
  const board = hand?.choices?.[p.uid];
  const got = hand?.stage === 'result' && inHand ? (hand.payouts?.[p.uid] ?? 0) - ANTE : null;
  return (
    <li
      className={['amu-p', p.uid === uid ? 'is-me' : '', !inHand ? 'is-wait' : '', off ? 'is-off' : '', hit ? 'is-hit' : ''].join(' ')}
      style={hit ? ({ ['--c' as string]: SHOCK_COLOR[hit] } as React.CSSProperties) : undefined}
    >
      {hit ? (
        <span className="amu-shock" key={hitId} aria-hidden="true">
          {Array.from({ length: SHOCK_RINGS[hit] ?? 2 }, (_, i) => (
            <i key={i} style={{ animationDelay: `${i * 170}ms` }} />
          ))}
        </span>
      ) : null}
      <span className="amu-p__name">
        {off ? <i className="aof-seat__off" title="Disconnected">⚡</i> : null}
        {p.name}
      </span>
      <span className="amu-p__pt tnum">{fmt(p.stack)}</span>
      <span className="amu-p__state">
        {hand?.stage === 'choice' && inHand ? (
          <b className={hand.confirmed[p.uid] ? 'is-ok' : ''}>{hand.confirmed[p.uid] ? '✓ LOCKED' : '…'}</b>
        ) : shown ? (
          <>
            <span className="amu-p__hole">
              {shown.map((c) => (
                <Card key={c} card={c} size="xs" flip />
              ))}
            </span>
            <b>{board !== undefined && hand ? boardName(board, hand.boardCount) : ''}</b>
            {hand?.auto?.[p.uid] ? <em>AUTO</em> : null}
          </>
        ) : !inHand ? (
          <em>WAIT</em>
        ) : null}
      </span>
      {odds && shown ? (
        <span className="aof-seat__eq tnum amu-p__eq">
          <i style={{ width: `${Math.round(odds.eq * 100)}%` }} />
          <b>
            {odds.sole ? '独占' : pctText(odds.eq)} · {fmt(odds.pot)}
          </b>
        </span>
      ) : null}
      {got !== null ? <b className={`amu-p__delta tnum ${got > 0 ? 'is-up' : got < 0 ? 'is-down' : ''}`}>{signed(got)}</b> : null}
    </li>
  );
}

function TopupDialog({ me, pending, inHand, onClose, onSubmit }: { me: AmuPlayer; pending: number; inHand: boolean; onClose: () => void; onSubmit: (amount: number) => void }) {
  const max = Math.floor((STACK_CAP - me.stack) / UNIT) * UNIT;
  const [amount, setAmount] = useState(max);
  const valid = Number.isInteger(amount) && amount > 0 && amount % UNIT === 0 && amount <= max;
  return (
    <Dialog
      title="チップを追加"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="aof-btn aof-btn--ghost" onClick={onClose}>
            CANCEL
          </button>
          <button type="button" className="aof-btn aof-btn--go" disabled={!valid} onClick={() => onSubmit(amount)}>
            ADD
          </button>
        </>
      }
    >
      <p className="aof-note">
        現在 <b className="tnum">{fmt(me.stack)}</b> pt。追加後は {fmt(STACK_CAP)} pt まで({UNIT} pt 単位)。
      </p>
      <label className="aof-field">
        <span>Amount</span>
        <input
          className="tnum"
          type="number"
          inputMode="numeric"
          min={UNIT}
          max={max}
          step={UNIT}
          value={amount}
          onChange={(e) => setAmount(Number(e.target.value))}
        />
      </label>
      <button type="button" className="aof-btn aof-btn--ghost" onClick={() => setAmount(max)}>
        MAX (+{fmt(max)})
      </button>
      {inHand ? <p className="aof-note">ハンド中の申請は、ハンド終了後に反映されます。その時点で持ち点が {fmt(TOPUP_BELOW)} pt を超えていたら取り消されます。</p> : null}
      {pending ? <p className="aof-warn">申請中: +{fmt(pending)} pt(すでに申請があります。送ると上書きします)</p> : null}
      {valid ? null : <p className="aof-error">{UNIT} pt 単位で、1〜{fmt(max)} の範囲にしてください</p>}
    </Dialog>
  );
}

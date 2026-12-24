import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { WARN_SEC } from '../constants';
import { describe, evaluate } from '../logic/evaluate';
import { bbText, chipText } from '../logic/format';
import { myWinningRivers, analyzeRivers } from '../logic/squeeze';
import { serverNow } from '../net/firebase';
import { useNow } from '../net/hooks';
import { IOContext } from './io';
import type { HandPub, MomentItem, PlayerPub, TableDoc, Uid } from '../types';
import { FX_SHAKE, MomentFx } from './MomentFx';
import { Card } from './Card';
import { Confetti } from './Confetti';
import { HistoryModal } from './History';
import { PeelCard } from './PeelCard';
import { isMuted, setMuted, sfx, subscribeMute } from './sfx';
import { TurnBar } from './TurnBar';
import { useEquity } from './useEquity';

interface Props {
  tableKey: string;
  uid: Uid;
  table: TableDoc;
  online: Set<Uid>;
  presenceReady: boolean;
}

/**
 * 座席位置(felt に対する %)。人数ごとにボード・ポットと重ならない配置を決め打ちする。
 * k = 自分から時計回りに数えた順番(0 = 自分 = 手前中央)。
 */
const SEAT_LAYOUT: Record<number, [number, number][]> = {
  2: [[50, 88], [50, 13]],
  3: [[50, 88], [16, 26], [84, 26]],
  4: [[50, 88], [12, 70], [50, 13], [88, 70]],
  5: [[50, 88], [12, 70], [14, 28], [86, 28], [88, 70]],
  6: [[50, 88], [12, 70], [12, 30], [50, 13], [88, 30], [88, 70]],
};

function seatPos(k: number, n: number): { left: number; top: number } {
  const [left, top] = (SEAT_LAYOUT[n] ?? SEAT_LAYOUT[6])[k];
  return { left, top };
}

function towardCenter(p: { left: number; top: number }, t: number): { left: number; top: number } {
  return { left: p.left + (50 - p.left) * t, top: p.top + (47 - p.top) * t };
}

const CHIP_COLORS = ['#ff3b5c', '#35c8ff', '#3ddc97', '#ffd23f', '#9d6bff', '#f5f3ff'];

/** テーブルに置かれたチップ(額が大きいほど枚数が増える) */
function Chips({ amount, bb }: { amount: number; bb: number }) {
  const n = Math.max(1, Math.min(6, Math.ceil(Math.log2(amount / Math.max(1, bb) + 1))));
  return (
    <span className="aof-chips" style={{ height: 16 + n * 3 }} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <i key={i} style={{ bottom: i * 3, background: CHIP_COLORS[i % CHIP_COLORS.length], animationDelay: `${i * 40}ms` }} />
      ))}
    </span>
  );
}

function useMuted(): boolean {
  const [m, setM] = useState(isMuted());
  useEffect(() => subscribeMute(() => setM(isMuted())), []);
  return m;
}

export function Game({ tableKey, uid, table, online, presenceReady }: Props) {
  const io = useContext(IOContext);
  const hand = table.hand;
  const muted = useMuted();
  const now = useNow(500);
  const [showBB, setShowBB] = useState(true);
  const [histOpen, setHistOpen] = useState(false);
  const [fastFold, setFastFold] = useState<number | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [allinFlash, setAllinFlash] = useState<{ name: string; id: number } | null>(null);
  const [fxLive, setFxLive] = useState<{ id: string; items: MomentItem[] } | null>(null);
  const [sqDone, setSqDone] = useState<number | null>(null);
  const [shownFold, setShownFold] = useState<number | null>(null);

  const players = useMemo(() => Object.values(table.players).sort((a, b) => a.seat - b.seat), [table.players]);
  const me = table.players[uid] as PlayerPub | undefined;
  const myHoles = io.useMyHoles(tableKey, uid, table.gameId);
  const myHole = hand ? myHoles[String(hand.no)] : undefined;
  const inHand = (u: Uid) => !!hand && u in hand.startStacks;
  const isActive = (u: Uid) => inHand(u) && hand!.acts[u] !== 'fold';
  const amActive = !!hand && isActive(uid);
  const bb = hand?.bbAmt ?? 1;
  const fmt = (v: number) => (showBB ? bbText(v, bb) : chipText(v));
  // 平均スタック(総チップ ÷ 残り人数)と、自分の現在の順位(スタック順。脱落後は最終順位)
  const alive = players.filter((p) => p.rank === null || p.stack > 0);
  // 順位はハンド中のベット前スタックで比べる(オールインで 0 になって順位が揺れないように)
  const ranked = (p: PlayerPub) => (hand && hand.stage !== 'result' && inHand(p.uid) ? hand.startStacks[p.uid] : p.stack);
  const avgStack = alive.length ? table.totalChips / alive.length : 0;
  const myRank = me ? (me.rank !== null && me.stack === 0 ? me.rank : 1 + alive.filter((p) => ranked(p) > ranked(me)).length) : null;

  // ---- equity (public info only) ----
  // 並び順は席順で固定する(Firestore から返るキー順や、ポットの勝者に引きずられて入れ替わらないように)
  const shownUids = hand
    ? Object.keys(hand.shown).sort((a, b) => (table.players[a]?.seat ?? 0) - (table.players[b]?.seat ?? 0))
    : [];
  const eqHoles = hand && hand.showdown && shownUids.length >= 2 && hand.stage !== 'action' ? shownUids.map((u) => hand.shown[u]) : null;
  const equity = useEquity(eqHoles, hand?.board ?? []);
  const eqOf = (u: Uid): number | null => {
    const i = shownUids.indexOf(u);
    return equity && i >= 0 ? equity[i] : null;
  };
  // ---- squeeze ----
  const squeezing = hand?.stage === 'squeeze' && !!hand.squeeze;
  const squeezeCard = io.useSqueezeCard(tableKey, uid, table.gameId, hand?.no ?? 0, squeezing && amActive);
  const outcomes = useMemo(
    () => (squeezing && hand ? analyzeRivers(hand.shown, hand.board, hand.pots) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [squeezing, hand?.no, hand?.board.length],
  );
  const myRivers = useMemo(
    () => (squeezing && hand && amActive ? myWinningRivers(outcomes, hand.pots, uid) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [outcomes, amActive],
  );

  // スクイーズ用のカード画像は、ゲーム開始時に先読みしておく
  useEffect(() => {
    void import('./squeeze/cardArt');
  }, []);

  // ---- sound & effect triggers ----
  const prev = useRef<{ no: number; stage: string; actor: Uid | null; acts: HandPub['acts']; board: number; status: string } | null>(null);
  useEffect(() => {
    if (!hand) return;
    const p = prev.current;
    if (!p || p.no !== hand.no) {
      sfx.deal();
      setFastFold(null);
      setSent(null);
      setSqDone(null);
    } else {
      if (p.stage !== hand.stage) {
        if (hand.stage === 'reveal') sfx.flip();
        if (['flop', 'turn', 'river'].includes(hand.stage)) sfx.board();
        if (hand.stage === 'result') {
          const myWon = hand.results[uid]?.won ?? 0;
          const myStart = hand.startStacks[uid];
          if (table.status === 'finished' && table.players[uid]?.rank === 1) sfx.champion();
          else if (me && me.stack === 0 && myStart !== undefined) sfx.bust();
          else if (myWon > 0) sfx.win();
        }
      }
      for (const u of Object.keys(hand.acts)) {
        if (p.acts[u] !== hand.acts[u]) {
          if (hand.acts[u] === 'allin' && p.acts[u] === undefined) {
            sfx.allin();
            setAllinFlash({ name: table.players[u]?.name ?? '', id: Date.now() });
          } else if (hand.acts[u] === 'fold') sfx.fold();
        }
      }
      if (p.actor !== hand.actor && hand.actor === uid) sfx.turn();
    }
    prev.current = { no: hand.no, stage: hand.stage, actor: hand.actor, acts: hand.acts, board: hand.board.length, status: table.status };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hand?.no, hand?.stage, hand?.actor, hand?.acts, table.status]);

  useEffect(() => {
    if (!allinFlash) return;
    const t = setTimeout(() => setAllinFlash(null), 1400);
    return () => clearTimeout(t);
  }, [allinFlash]);

  // ホストが判定したヒット演出を、出たばかりのものだけ再生する
  const fxId = hand?.fx?.id;
  useEffect(() => {
    const fx = hand?.fx;
    if (!fx || serverNow() - fx.at > 2500) return;
    setFxLive({ id: fx.id, items: fx.items });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fxId]);

  // 残り時間の警告音(自分の手番のみ)
  const myTurn = !!hand && hand.stage === 'action' && hand.actor === uid && !!hand.deadline;
  const lastWarn = useRef(0);
  useEffect(() => {
    if (!myTurn || !hand?.deadline || hand.quick) return;
    const left = Math.ceil((hand.deadline - now) / 1000);
    if (left > 0 && left <= WARN_SEC && lastWarn.current !== left + hand.turn * 100) {
      lastWarn.current = left + hand.turn * 100;
      sfx.warn();
    }
  }, [now, myTurn, hand?.deadline, hand?.quick, hand?.turn]);

  // ---- actions ----
  const act = (type: 'fold' | 'allin') => {
    if (!hand || !myTurn) return;
    const id = `${hand.no}:${hand.turn}`;
    if (sent === id) return;
    setSent(id);
    io.submitAction(tableKey, uid, table.gameId, hand.no, hand.turn, type);
  };
  useEffect(() => {
    if (myTurn && hand && fastFold === hand.no) act('fold');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn, hand?.turn]);

  const canReserve =
    !!hand && hand.stage === 'action' && amActive && hand.actor !== uid && !hand.acts[uid] && !(table.players[uid]?.stack === 0);
  const reserved = !!hand && fastFold === hand.no;

  if (!hand || !me) {
    return <div className="aof-loading">最初の Hand を配っています…</div>;
  }

  // ---- layout numbers ----
  const n = table.startPlayers;
  const k = (seat: number) => (seat - me.seat + n) % n;
  // ショーダウンの進行中(結果が出る前)
  const showAllIn = hand.showdown && ['reveal', 'flop', 'turn', 'squeeze', 'river'].includes(hand.stage);
  const totalPot = hand.stage === 'action' ? Object.values(hand.bets).reduce((a, b) => a + b, 0) : hand.pots.reduce((a, p) => a + p.amount, 0);
  const actor = hand.actor ? table.players[hand.actor] : null;

  // level info
  const settings = table.settings;
  let levelInfo = '';
  if (settings.mode === 'dynamic') levelInfo = `Dynamic · avg ${settings.n}BB`;
  else if (table.clock && hand.level !== null) {
    const elapsed = table.clock.elapsedMs + (now - table.clock.since);
    const lv = Math.min(Math.floor(Math.max(0, elapsed) / (settings.levelSec * 1000)), settings.levels.length - 1);
    const last = lv >= settings.levels.length - 1;
    const left = Math.max(0, (lv + 1) * settings.levelSec * 1000 - elapsed);
    const mm = String(Math.floor(left / 60000)).padStart(2, '0');
    const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, '0');
    levelInfo = last
      ? `Lv ${lv + 1} (final)`
      : `Lv ${lv + 1} · ${mm}:${ss} · next ${chipText(settings.levels[lv + 1])}/${chipText(settings.levels[lv + 1] * 2)}`;
  }

  const hostOffline = presenceReady && table.hostId !== uid && !online.has(table.hostId) && table.status === 'playing';

  const myStrength =
    myHole && amActive && hand.board.length >= 3 ? describe(evaluate(myHole.concat(hand.board))) : null;
  const canShowFold = hand.stage === 'result' && inHand(uid) && !amActive && !!myHole && !hand.foldShown?.[uid] && shownFold !== hand.no;
  // メインポットの獲得者。複数ならチョップとして全員を並べる
  const potWinners =
    hand.stage === 'result' && hand.showdown
      ? (hand.pots[0]?.winners ?? []).filter((u) => (hand.results[u]?.won ?? 0) > 0)
      : [];
  const winnerHand = potWinners.length
    ? { names: potWinners.map((u) => table.players[u]?.name ?? '?'), handName: hand.results[potWinners[0]]?.handName, chop: potWinners.length > 1 }
    : undefined;

  // ---- action bar ----
  let foldLabel = 'FOLD';
  let foldCls = 'aof-act aof-act--fold';
  let allinCls = 'aof-act aof-act--allin';
  let foldDisabled = true;
  let allinDisabled = true;
  if (myTurn) {
    foldDisabled = allinDisabled = sent === `${hand.no}:${hand.turn}`;
  } else if (canReserve) {
    foldLabel = reserved ? 'Fast FOLD ✓' : 'Fast FOLD';
    foldDisabled = false;
    allinCls += ' is-off';
  } else {
    foldCls += ' is-off';
    allinCls += ' is-off';
  }

  return (
    <div className="aof-game">
      <header className="aof-hud">
        <div className="aof-hud__main">
          <b className="tnum">Hand #{hand.no}</b>
          <span className="tnum aof-hud__blinds">
            SB {chipText(hand.sbAmt)} / BB {chipText(hand.bbAmt)}
          </span>
        </div>
        <div className="aof-hud__sub tnum">{levelInfo}</div>
        <div className="aof-hud__btns">
          <button type="button" className="aof-icon-btn" onClick={() => setHistOpen(true)} aria-label="Hand history">
            ☰
          </button>
          <button
            type="button"
            className="aof-icon-btn"
            onClick={() => {
              setMuted(!muted);
            }}
            aria-label={muted ? 'ミュート解除' : 'ミュート'}
            aria-pressed={muted}
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      <div
        className={`aof-felt ${fxLive ? `is-shake-${FX_SHAKE[fxLive.items[0].kind] ?? 'none'}` : ''}`}
        onClick={() => setShowBB((v) => !v)}
        role="button"
        tabIndex={0}
        aria-label="タップで BB と chips を切り替え"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') setShowBB((v) => !v);
        }}
      >
        <div className="aof-felt__rim" />
        <div className="aof-center">
          <div className="aof-pot tnum">
            {totalPot > 0 && hand.stage !== 'action' ? <Chips amount={totalPot} bb={bb} /> : null}
            <span>POT</span>
            <b key={totalPot}>{fmt(totalPot)}</b>
          </div>
          <div className="aof-board">
            {[0, 1, 2, 3, 4].map((i) => {
              const c = hand.board[i];
              return c ? (
                <Card key={`${hand.no}-${c}`} card={c} size="md" flip className="aof-board__card" />
              ) : (
                <span key={i} className="aof-board__slot" />
              );
            })}
          </div>
          <p className="aof-standing tnum">
            <span>AVG <b>{fmt(avgStack)}</b></span>
            {myRank !== null ? (
              <span>
                RANK <b>{myRank}</b>/{me && me.rank !== null && me.stack === 0 ? table.startPlayers || players.length : alive.length}
              </span>
            ) : null}
          </p>
          <p className="aof-unit-hint">{showBB ? 'BB' : 'Chips'} · テーブルをタップで切り替え</p>
        </div>

        {hand.stage === 'action' || hand.stage === 'reveal'
          ? players.map((p) => {
              const bet = hand.bets[p.uid] ?? 0;
              if (!inHand(p.uid) || bet <= 0) return null;
              const sp = seatPos(k(p.seat), n);
              const bp = towardCenter(sp, k(p.seat) === 0 ? 0.4 : 0.58);
              return (
                <div key={`bet-${hand.no}-${p.uid}`} className="aof-bet" style={{ left: `${bp.left}%`, top: `${bp.top}%` }}>
                  <Chips amount={bet} bb={bb} />
                  <span className="aof-bet__amt tnum">{fmt(bet)}</span>
                </div>
              );
            })
          : null}
        {players.map((p) => {
          const pos = seatPos(k(p.seat), n);
          const playing = inHand(p.uid);
          const active = isActive(p.uid);
          const out = p.rank !== null && p.stack === 0;
          const a = hand.acts[p.uid];
          const won = hand.stage === 'result' ? hand.results[p.uid]?.won ?? 0 : 0;
          const e = eqOf(p.uid);
          const shown = hand.shown[p.uid];
          const isActor = hand.actor === p.uid && hand.stage === 'action';
          const offline = presenceReady && !p.isBot && !online.has(p.uid);
          return (
            <div
              key={p.uid}
              className={[
                'aof-seat',
                p.uid === uid ? 'is-me' : '',
                isActor ? 'is-actor' : '',
                out ? 'is-out' : '',
                playing && !active ? 'is-folded' : '',
                won > 0 ? 'is-winner' : '',
              ].join(' ')}
              style={{
                left: `${pos.left}%`,
                top: `${pos.top}%`,
                ['--l' as string]: pos.left,
                ['--t' as string]: pos.top,
              }}
            >
              {playing && !active && p.uid !== uid && hand.foldShown?.[p.uid] ? (
                <span className="aof-seat__cards is-mucked" key={`${hand.no}-fold-cards`}>
                  {hand.foldShown[p.uid].map((c, i) => (
                    <Card key={c} card={c} size="oth" flip dim className={`deal d${i}`} />
                  ))}
                </span>
              ) : null}
              {playing && active && p.uid !== uid && !out ? (
                <span className="aof-seat__cards" key={`${hand.no}-cards`}>
                  {shown ? (
                    shown.map((c, i) => <Card key={c} card={c} size="oth" flip className={`deal d${i}`} />)
                  ) : (
                    <>
                      <Card size="oth" className="deal d0" />
                      <Card size="oth" className="deal d1" />
                    </>
                  )}
                </span>
              ) : null}
              <span className="aof-seat__box">
                <span className="aof-seat__name">
                  {offline ? <i className="aof-seat__off" title="Disconnected">⚡</i> : null}
                  {p.name}
                </span>
                {showAllIn && active ? (
                  // ショーダウン中は、オールインしたチップ(そのハンドの開始時スタック)を赤い三角つきで表示する
                  <span className="aof-seat__stack aof-seat__stack--allin tnum">
                    <i className="aof-allin-mark" aria-label="ALL-IN" />
                    {fmt(hand.startStacks[p.uid] ?? p.stack)}
                  </span>
                ) : (
                  <span className="aof-seat__stack tnum">{out ? `#${p.rank}` : fmt(p.stack)}</span>
                )}
                {e !== null ? (
                  <span className="aof-seat__eq tnum">
                    <i style={{ width: `${Math.round(e * 100)}%` }} />
                    <b>{(e * 100).toFixed(1)}%</b>
                  </span>
                ) : null}
                {p.seat === hand.button ? (
                  <span className={`aof-dealer ${pos.left < 50 ? 'is-right' : 'is-left'}`} title="Dealer button">
                    D
                  </span>
                ) : null}
                <span className="aof-seat__marks">
                  {p.seat === hand.sb ? <i className="mk mk--sb">SB</i> : null}
                  {p.seat === hand.bb ? <i className="mk mk--bb">BB</i> : null}
                </span>
              </span>
              {playing && a === 'fold' ? <span className="aof-seat__act is-fold">FOLD</span> : null}
              {playing && a === 'allin' && hand.stage !== 'result' ? <span className="aof-seat__act is-allin">ALL-IN</span> : null}
              {won > 0 ? (
                <span className="aof-seat__won tnum" key={`w${hand.no}`}>
                  +{fmt(won)}
                </span>
              ) : null}
              {won > 0
                ? Array.from({ length: 6 }, (_, i) => (
                    <i
                      key={i}
                      className="aof-chipfly"
                      style={{ animationDelay: `${i * 70}ms` }}
                    />
                  ))
                : null}
            </div>
          );
        })}

        {allinFlash ? (
          <div className="aof-allin-flash" key={allinFlash.id}>
            <b>ALL-IN!</b>
            <span>{allinFlash.name}</span>
          </div>
        ) : null}
        {fxLive ? (
          <MomentFx
            key={fxLive.id}
            items={fxLive.items}
            anchor={(u) => {
              const pl = table.players[u];
              return pl ? seatPos(k(pl.seat), n) : { left: 50, top: 46 };
            }}
            name={(u) => table.players[u]?.name ?? ''}
            onEnd={() => setFxLive(null)}
          />
        ) : null}
        {winnerHand ? (
          <div className="aof-bighand" key={`bh${hand.no}`}>
            <span>{winnerHand.chop ? `CHOP : ${winnerHand.names.join(' & ')}` : winnerHand.names[0]}</span>
            <b>{winnerHand.handName}</b>
          </div>
        ) : null}
      </div>

      <div className="aof-mine">
        <div className="aof-mine__cards" key={`mine-${hand.no}`}>
          {myHole && inHand(uid) ? (
            myHole.map((c, i) => (
              <Card key={c} card={c} size="mine" dim={!amActive} className={`deal-me d${i}`} hit={hand.stage === 'result' && (hand.results[uid]?.won ?? 0) > 0} />
            ))
          ) : (
            <span className="aof-note">{me.rank !== null && me.stack === 0 ? `#${me.rank} で終了しました。観戦中です` : '次の Hand を待っています…'}</span>
          )}
        </div>
        {myStrength ? <p className="aof-mine__strength">{myStrength}</p> : null}
        {canShowFold ? (
          <button
            type="button"
            className="aof-btn aof-btn--ghost aof-showfold"
            onClick={() => {
              setShownFold(hand.no);
              io.submitShowFold(tableKey, uid, table.gameId, hand.no);
            }}
          >
            SHOW HAND
          </button>
        ) : null}
        {inHand(uid) && !amActive && hand.stage === 'result' && (hand.foldShown?.[uid] || shownFold === hand.no) ? (
          <p className="aof-note aof-showfold__done">みんなに公開しました</p>
        ) : null}
      </div>

      {hand.stage === 'action' && actor && hand.deadline && hand.turnStart && !hand.quick ? (
        <TurnBar start={hand.turnStart} deadline={hand.deadline} label={actor.uid === uid ? 'あなたの番' : actor.name} />
      ) : (
        <div className="aof-turnbar aof-turnbar--idle" />
      )}

      <div className="aof-actions" data-nosound>
        <button
          type="button"
          className={foldCls}
          disabled={foldDisabled}
          onClick={(e) => {
            e.stopPropagation();
            if (myTurn) act('fold');
            else if (canReserve) setFastFold(reserved ? null : hand.no);
          }}
        >
          {foldLabel}
        </button>
        <button
          type="button"
          className={allinCls}
          disabled={allinDisabled}
          onClick={(e) => {
            e.stopPropagation();
            act('allin');
          }}
        >
          ALL-IN
        </button>
      </div>

      {squeezing && hand.squeeze ? (
        <SqueezePanel
          hand={hand}
          table={table}
          uid={uid}
          amActive={amActive}
          card={squeezeCard}
          equity={equity}
          shownUids={shownUids}
          rivers={myRivers}
          done={sqDone === hand.no || !!hand.squeeze.done[uid]}
          onDone={() => {
            setSqDone(hand.no);
            sfx.flip();
            io.submitSqueezeDone(tableKey, uid, table.gameId, hand.no);
          }}
        />
      ) : null}

      {hostOffline ? (
        <div className="aof-overlay" role="status">
          <b>ホストを待っています</b>
          <span>ホストが戻るまでゲームは一時停止します。</span>
        </div>
      ) : null}
      {table.status === 'finished' && table.players[uid]?.rank === 1 ? <Confetti /> : null}
      {table.status === 'finished' && table.players[uid]?.rank !== 1 ? (
        <div className="aof-champion" key="champ">
          <span>CHAMPION</span>
          <b>{players.find((p) => p.rank === 1)?.name}</b>
        </div>
      ) : null}
      {table.status === 'finished' && table.players[uid]?.rank === 1 ? (
        <div className="aof-champion" key="champ-me">
          <span>YOU ARE THE</span>
          <b>CHAMPION!</b>
        </div>
      ) : null}

      {histOpen ? (
        <HistoryModal tableKey={tableKey} gameId={table.gameId} uid={uid} myHoles={myHoles} onClose={() => setHistOpen(false)} />
      ) : null}
    </div>
  );
}

const OUTS_DETAIL_MAX = 15;

/** 15枚以下のときだけカードを具体的に表示し、16枚以上は枚数のみ。 */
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

interface SqProps {
  hand: HandPub;
  table: TableDoc;
  uid: Uid;
  amActive: boolean;
  card: string | null;
  equity: number[] | null;
  shownUids: Uid[];
  rivers: ReturnType<typeof myWinningRivers>;
  done: boolean;
  onDone: () => void;
}

function SqueezePanel({ hand, table, uid, amActive, card, equity, shownUids, rivers, done, onDone }: SqProps) {
  const sq = hand.squeeze!;
  const name = (u: Uid) => table.players[u]?.name ?? '?';
  return (
    <div className="aof-squeeze" role="dialog" aria-label="リバーをスクイーズ">
      <div className="aof-squeeze__head">
        <b>THE RIVER</b>
        <TurnBar start={hand.stageAt} deadline={sq.deadline} />
      </div>

      <ul className="aof-squeeze__eq">
        {shownUids.map((u, i) => (
          <li key={u} className={u === uid ? 'is-me' : ''}>
            <span>{name(u)}</span>
            <span className="aof-squeeze__hole">
              {hand.shown[u]?.map((c) => <Card key={c} card={c} size="xs" />)}
            </span>
            <span className="aof-seat__eq tnum">
              <i style={{ width: `${Math.round((equity?.[i] ?? 0) * 100)}%` }} />
              <b>{equity ? `${(equity[i] * 100).toFixed(1)}%` : '…'}</b>
            </span>
            <span className="aof-squeeze__tick">{sq.done[u] ? '✓' : ''}</span>
          </li>
        ))}
      </ul>

      <div className="aof-squeeze__board" aria-label="Board">
        {hand.board.map((c) => (
          <Card key={c} card={c} size="sm" />
        ))}
        <span className="aof-board__slot aof-board__slot--sm" />
      </div>

      <div className="aof-squeeze__stage">
        {amActive && card ? (
          <PeelCard card={card} done={done} onDone={onDone} />
        ) : amActive ? (
          <Card size="xl" />
        ) : (
          <>
            <Card size="xl" />
            <p className="aof-note">全員がスクイーズし終わるのを待っています…</p>
          </>
        )}
      </div>

      {amActive
        ? rivers.map((r) => {
            const pot = hand.pots[r.potIndex];
            return (
              <div className="aof-squeeze__outs" key={r.potIndex}>
                <h4>
                  {r.potIndex === 0 ? 'Main pot' : `Side pot ${r.potIndex}`} <span className="tnum">{chipText(pot.amount)}</span>
                </h4>
                <OutsRow kind="win" label="Win" cards={r.win} />
                <OutsRow kind="chop" label="Chop" cards={r.chop} />
                <OutsRow kind="lose" label="Lose" cards={r.lose} />
              </div>
            );
          })
        : null}
    </div>
  );
}

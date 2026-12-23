import { useEffect, useMemo, useRef, useState } from 'react';
import { WARN_SEC } from '../constants';
import { describe, evaluate } from '../logic/evaluate';
import { bbText, chipText } from '../logic/format';
import { myWinningRivers, analyzeRivers } from '../logic/squeeze';
import { useMyHoles, useNow, useSqueezeCard } from '../net/hooks';
import { submitAction, submitSqueezeDone } from '../net/tableApi';
import type { HandPub, PlayerPub, TableDoc, Uid } from '../types';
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

function seatPos(k: number, n: number): { left: number; top: number } {
  const theta = ((90 + (k * 360) / n) * Math.PI) / 180;
  return { left: 50 + 41 * Math.cos(theta), top: 47 + 42 * Math.sin(theta) };
}

function useMuted(): boolean {
  const [m, setM] = useState(isMuted());
  useEffect(() => subscribeMute(() => setM(isMuted())), []);
  return m;
}

export function Game({ tableKey, uid, table, online, presenceReady }: Props) {
  const hand = table.hand;
  const muted = useMuted();
  const now = useNow(500);
  const [showBB, setShowBB] = useState(true);
  const [histOpen, setHistOpen] = useState(false);
  const [fastFold, setFastFold] = useState<number | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [allinFlash, setAllinFlash] = useState<{ name: string; id: number } | null>(null);
  const [reversal, setReversal] = useState<number>(0);
  const [sqDone, setSqDone] = useState<number | null>(null);

  const players = useMemo(() => Object.values(table.players).sort((a, b) => a.seat - b.seat), [table.players]);
  const me = table.players[uid] as PlayerPub | undefined;
  const myHoles = useMyHoles(tableKey, uid, table.gameId);
  const myHole = hand ? myHoles[String(hand.no)] : undefined;
  const inHand = (u: Uid) => !!hand && u in hand.startStacks;
  const isActive = (u: Uid) => inHand(u) && hand!.acts[u] !== 'fold';
  const amActive = !!hand && isActive(uid);
  const bb = hand?.bbAmt ?? 1;
  const fmt = (v: number) => (showBB ? bbText(v, bb) : chipText(v));

  // ---- equity (public info only) ----
  const shownUids = hand ? Object.keys(hand.shown) : [];
  const eqHoles = hand && hand.showdown && shownUids.length >= 2 && hand.stage !== 'action' ? shownUids.map((u) => hand.shown[u]) : null;
  const equity = useEquity(eqHoles, hand?.board ?? []);
  const eqOf = (u: Uid): number | null => {
    const i = shownUids.indexOf(u);
    return equity && i >= 0 ? equity[i] : null;
  };
  const lead = useRef<{ no: number; uid: Uid | null }>({ no: 0, uid: null });
  useEffect(() => {
    if (!equity || !hand) return;
    let best = 0;
    equity.forEach((e, i) => {
      if (e > equity[best]) best = i;
    });
    const leader = shownUids[best];
    if (lead.current.no === hand.no && lead.current.uid && lead.current.uid !== leader && equity[best] > 0.5) {
      setReversal(Date.now());
      sfx.reversal();
    }
    lead.current = { no: hand.no, uid: leader };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [equity]);

  // ---- squeeze ----
  const squeezing = hand?.stage === 'squeeze' && !!hand.squeeze;
  const squeezeCard = useSqueezeCard(tableKey, uid, table.gameId, hand?.no ?? 0, squeezing && amActive);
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
    void submitAction(tableKey, uid, table.gameId, hand.no, hand.turn, type);
  };
  useEffect(() => {
    if (myTurn && hand && fastFold === hand.no) act('fold');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myTurn, hand?.turn]);

  const canReserve =
    !!hand && hand.stage === 'action' && amActive && hand.actor !== uid && !hand.acts[uid] && !(table.players[uid]?.stack === 0);
  const reserved = !!hand && fastFold === hand.no;

  if (!hand || !me) {
    return <div className="aof-loading">Dealing the first hand…</div>;
  }

  // ---- layout numbers ----
  const n = table.startPlayers;
  const k = (seat: number) => (seat - me.seat + n) % n;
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
  const winnerHand = hand.stage === 'result' && hand.showdown
    ? Object.entries(hand.results).find(([u, r]) => r.won > 0 && hand.pots[0]?.winners.includes(u))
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
            aria-label={muted ? 'Unmute' : 'Mute'}
            aria-pressed={muted}
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </header>

      <div
        className="aof-felt"
        onClick={() => setShowBB((v) => !v)}
        role="button"
        tabIndex={0}
        aria-label="Tap to switch between BB and chips"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') setShowBB((v) => !v);
        }}
      >
        <div className="aof-felt__rim" />
        <div className="aof-center">
          <div className="aof-pot tnum">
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
          <p className="aof-unit-hint">{showBB ? 'BB' : 'Chips'} · tap table to switch</p>
        </div>

        {players.map((p) => {
          const pos = seatPos(k(p.seat), n);
          const playing = inHand(p.uid);
          const active = isActive(p.uid);
          const out = p.rank !== null && p.stack === 0;
          const a = hand.acts[p.uid];
          const bet = hand.bets[p.uid] ?? 0;
          const won = hand.stage === 'result' ? hand.results[p.uid]?.won ?? 0 : 0;
          const e = eqOf(p.uid);
          const shown = hand.shown[p.uid];
          const isActor = hand.actor === p.uid && hand.stage === 'action';
          const offline = presenceReady && !online.has(p.uid);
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
              {playing && active && p.uid !== uid && !out ? (
                <span className="aof-seat__cards" key={`${hand.no}-cards`}>
                  {shown ? (
                    shown.map((c, i) => <Card key={c} card={c} size="xs" flip className={`deal d${i}`} />)
                  ) : (
                    <>
                      <Card size="xs" className="deal d0" />
                      <Card size="xs" className="deal d1" />
                    </>
                  )}
                </span>
              ) : null}
              <span className="aof-seat__box">
                <span className="aof-seat__name">
                  {offline ? <i className="aof-seat__off" title="Disconnected">⚡</i> : null}
                  {p.name}
                </span>
                <span className="aof-seat__stack tnum">{out ? `#${p.rank}` : fmt(p.stack)}</span>
                {e !== null ? (
                  <span className="aof-seat__eq tnum">
                    <i style={{ width: `${Math.round(e * 100)}%` }} />
                    <b>{(e * 100).toFixed(1)}%</b>
                  </span>
                ) : null}
              </span>
              <span className="aof-seat__marks">
                {p.seat === hand.button ? <i className="mk mk--d">D</i> : null}
                {p.seat === hand.sb ? <i className="mk mk--sb">SB</i> : null}
                {p.seat === hand.bb ? <i className="mk mk--bb">BB</i> : null}
              </span>
              {playing && a === 'fold' ? <span className="aof-seat__act is-fold">FOLD</span> : null}
              {playing && a === 'allin' && hand.stage !== 'result' ? <span className="aof-seat__act is-allin">ALL-IN</span> : null}
              {playing && bet > 0 && (hand.stage === 'action' || hand.stage === 'reveal') && a !== 'allin' ? (
                <span className="aof-seat__bet tnum">{fmt(bet)}</span>
              ) : null}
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
        {reversal && Date.now() - reversal < 1800 ? (
          <div className="aof-reversal" key={reversal}>
            REVERSAL!
          </div>
        ) : null}
        {winnerHand ? (
          <div className="aof-bighand" key={`bh${hand.no}`}>
            <span>{table.players[winnerHand[0]]?.name}</span>
            <b>{winnerHand[1].handName}</b>
          </div>
        ) : null}
      </div>

      {hand.stage === 'result' ? <ResultPanel hand={hand} table={table} fmt={fmt} /> : null}

      <div className="aof-mine">
        <div className="aof-mine__cards" key={`mine-${hand.no}`}>
          {myHole && inHand(uid) ? (
            myHole.map((c, i) => (
              <Card key={c} card={c} size="lg" dim={!amActive} className={`deal-me d${i}`} hit={hand.stage === 'result' && (hand.results[uid]?.won ?? 0) > 0} />
            ))
          ) : (
            <span className="aof-note">{me.rank !== null && me.stack === 0 ? `You finished #${me.rank}. Spectating.` : 'Waiting for the next hand…'}</span>
          )}
        </div>
        {myStrength ? <p className="aof-mine__strength">{myStrength}</p> : null}
      </div>

      {hand.stage === 'action' && actor && hand.deadline && hand.turnStart && !hand.quick ? (
        <TurnBar start={hand.turnStart} deadline={hand.deadline} label={actor.uid === uid ? 'Your turn' : actor.name} />
      ) : (
        <div className="aof-turnbar aof-turnbar--idle" />
      )}

      <div className="aof-actions">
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
            void submitSqueezeDone(tableKey, uid, table.gameId, hand.no);
          }}
        />
      ) : null}

      {hostOffline ? (
        <div className="aof-overlay" role="status">
          <b>Waiting for host</b>
          <span>The game is paused until the host comes back.</span>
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

function ResultPanel({ hand, table, fmt }: { hand: HandPub; table: TableDoc; fmt: (v: number) => string }) {
  const name = (u: Uid) => table.players[u]?.name ?? '?';
  return (
    <div className="aof-result" key={`res${hand.no}`}>
      {hand.pots.map((p, i) => (
        <p key={i} className="tnum">
          <span>{i === 0 ? 'Main pot' : `Side pot ${i}`} {fmt(p.amount)}</span>
          <b>
            {p.winners.map((w) => name(w)).join(' & ')}
            {hand.showdown && p.winners.length === 1 && hand.results[p.winners[0]]?.handName ? ` — ${hand.results[p.winners[0]].handName}` : ''}
            {p.winners.length > 1 ? ' (chop)' : ''}
          </b>
        </p>
      ))}
      {hand.refund ? (
        <p className="tnum">
          <span>Returned</span>
          <b>
            {fmt(hand.refund.amount)} → {name(hand.refund.uid)}
          </b>
        </p>
      ) : null}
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
    <div className="aof-squeeze" role="dialog" aria-label="Squeeze the river">
      <div className="aof-squeeze__head">
        <b>THE RIVER</b>
        <TurnBar start={hand.stageAt} deadline={sq.deadline} />
      </div>

      <ul className="aof-squeeze__eq">
        {shownUids.map((u, i) => (
          <li key={u} className={u === uid ? 'is-me' : ''}>
            <span>{name(u)}</span>
            <span className="aof-seat__eq tnum">
              <i style={{ width: `${Math.round((equity?.[i] ?? 0) * 100)}%` }} />
              <b>{equity ? `${(equity[i] * 100).toFixed(1)}%` : '…'}</b>
            </span>
            <span className="aof-squeeze__tick">{sq.done[u] ? '✓' : ''}</span>
          </li>
        ))}
      </ul>

      <div className="aof-squeeze__stage">
        {amActive && card ? (
          <PeelCard card={card} done={done} onDone={onDone} />
        ) : amActive ? (
          <Card size="xl" />
        ) : (
          <>
            <Card size="xl" />
            <p className="aof-note">Waiting for players to squeeze…</p>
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
                <div>
                  <span className="aof-outs__label is-win">Win · {r.win.length}</span>
                  <span className="aof-outs__cards">
                    {r.win.length ? r.win.map((c) => <Card key={c} card={c} size="xs" />) : <em>none</em>}
                  </span>
                </div>
                <div>
                  <span className="aof-outs__label is-chop">Chop · {r.chop.length}</span>
                  <span className="aof-outs__cards">
                    {r.chop.length ? r.chop.map((c) => <Card key={c} card={c} size="xs" />) : <em>none</em>}
                  </span>
                </div>
              </div>
            );
          })
        : null}
    </div>
  );
}

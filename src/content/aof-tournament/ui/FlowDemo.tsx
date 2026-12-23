import { useEffect, useRef, useState } from 'react';
import { START_STACK } from '../constants';
import { defaultSettings } from '../logic/blinds';
import type { PlayerPub, TableDoc } from '../types';
import { Home } from './Home';
import { Lobby } from './Lobby';
import { Result } from './Result';
import { JoinError } from '../net/tableApi';

const ME = 'me';
const NAMES = ['Ace', 'Bluff', 'Chip', 'Dealer', 'Edge'];

function player(uid: string, name: string, seat: number): PlayerPub {
  return { uid, name, seat, stack: START_STACK, rank: null, joinedAt: seat };
}

function makeTable(hostId: string, players: PlayerPub[]): TableDoc {
  return {
    hostId, gameId: 'demo', status: 'waiting', settings: defaultSettings(),
    players: Object.fromEntries(players.map((p) => [p.uid, p])),
    hand: null, clock: null, startPlayers: 0, totalChips: 0, handCount: 0,
  };
}

/** ホスト/ゲストとして、ホーム → ロビーに入るまでの流れ(通信なし)。 */
export function FlowDemo({ role, onExit, onPlay }: { role: 'host' | 'guest'; onExit: () => void; onPlay: (bots: number) => void }) {
  const [key, setKey] = useState<string | null>(null);
  const [table, setTable] = useState<TableDoc | null>(null);
  const nameRef = useRef('You');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const addLater = (ms: number, idx: number) => {
    timers.current.push(
      setTimeout(() => {
        setTable((t) => (t && !t.players[`bot${idx}`] && Object.keys(t.players).length < 6 ? { ...t, players: { ...t.players, [`bot${idx}`]: player(`bot${idx}`, NAMES[idx - 1], idx + 1) } } : t));
      }, ms),
    );
  };

  const api = {
    create: async (_uid: string, name: string) => {
      nameRef.current = name;
      setTable(makeTable(ME, [player(ME, name, 0)]));
      addLater(1800, 1);
      addLater(3600, 2);
      addLater(5200, 3);
      return '482913';
    },
    join: async (_uid: string, k: string, name: string) => {
      nameRef.current = name;
      // 先頭の数字でエラー表示を試せる
      if (k.startsWith('9')) throw new JoinError('Table が見つかりません');
      if (k.startsWith('8')) throw new JoinError('Table は満員です');
      if (k.startsWith('7')) throw new JoinError('ゲームはすでに始まっています');
      setTable(makeTable('host', [player('host', 'Ace', 0), player('bot2', 'Bluff', 1), player(ME, name, 2)]));
      addLater(3000, 3);
    },
  };

  // 動作確認用: ?at=lobby でホームを飛ばしてロビーから始める
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('at') !== 'lobby') return;
    void (role === 'host' ? api.create(ME, 'You').then((k) => setKey(k)) : api.join(ME, '123456', 'You').then(() => setKey('123456')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (key && table) {
    const isHost = table.hostId === ME;
    const count = Object.keys(table.players).length;
    return (
      <>
        <Lobby
          tableKey={key}
          uid={ME}
          table={table}
          online={new Set(Object.keys(table.players))}
          onLeft={() => {
            timers.current.forEach(clearTimeout);
            setKey(null);
            setTable(null);
          }}
          actions={{
            save: (_k, s) => setTable((t) => (t ? { ...t, settings: s } : t)),
            start: () => onPlay(Math.min(5, Math.max(1, count - 1))),
            leave: () => undefined,
            kick: (_k, u) => {
              setTable((t) => {
                if (!t) return t;
                const players = { ...t.players };
                delete players[u];
                return { ...t, players };
              });
            },
            addBot: () => {
              setTable((t) => {
                if (!t || Object.keys(t.players).length >= 6) return t;
                const used = new Set(Object.values(t.players).map((p) => p.name));
                const base = ['Ace', 'Bluff', 'Chip', 'Dealer', 'Edge', 'Flush'].find((n) => !used.has(`Bot ${n}`)) ?? 'X';
                const uid = `bot_${Math.random().toString(36).slice(2, 8)}`;
                return { ...t, players: { ...t.players, [uid]: { ...player(uid, `Bot ${base}`, 9), joinedAt: Date.now(), isBot: true } } };
              });
            },
          }}
          footer={
            <p className="aof-note aof-demohint">
              {isHost
                ? 'デモ: 参加者は自動で増えます。Start を押すと、現在の人数の Bot 対戦に進みます。'
                : 'デモ: あなたはゲストです。設定を変えられるのはホストだけです。'}
            </p>
          }
        />
        {!isHost ? (
          <div className="aof-demo aof-demo--bar">
            <button type="button" className="aof-btn aof-btn--ghost" onClick={() => onPlay(Math.min(5, Math.max(1, count - 1)))}>
              ホストがゲームを開始した場合を見る
            </button>
          </div>
        ) : null}
        <button type="button" className="aof-demo-exit" onClick={onExit}>
          デモを終了
        </button>
      </>
    );
  }

  return (
    <>
      <Home
        uid={ME}
        onOpen={() => undefined}
        onEnter={(k) => setKey(k)}
        api={api}
        hint={
          role === 'host'
            ? 'デモ: 名前を入力して「CREATE TABLE」を押してください。'
            : 'デモ: 名前と好きな 6 桁の Table key を入力してください。先頭が 9 / 8 / 7 だと、順に「見つかりません」「満員」「開始済み」のエラーを確認できます。'
        }
      />
      <button type="button" className="aof-demo-exit" onClick={onExit}>
        デモを終了
      </button>
    </>
  );
}

/** GAME SET 画面のデモ。 */
export function ResultDemo({ onExit }: { onExit: () => void }) {
  const names = ['You', 'Ace', 'Bluff', 'Chip', 'Dealer'];
  const players: PlayerPub[] = names.map((n, i) => ({ ...player(i === 0 ? ME : `bot${i}`, n, i), rank: i + 1, stack: i === 0 ? START_STACK * 5 : 0 }));
  const table: TableDoc = { ...makeTable(ME, players), status: 'finished', handCount: 42 };
  return (
    <>
      <Result tableKey="DEMO" uid={ME} table={table} onHome={onExit} onRematch={onExit} />
      <button type="button" className="aof-demo-exit" onClick={onExit}>
        デモを終了
      </button>
    </>
  );
}

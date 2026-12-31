import type { MomentItem } from '../aof-tournament/types';

export type Uid = string;

export interface AmuPlayer {
  uid: Uid;
  name: string;
  seat: number;
  /** 持ち点 */
  stack: number;
  /** 追加したチップの合計 */
  added: number;
  /** 処理済みのチップ追加申請 */
  topSeq?: number;
  joinedAt: number;
  isBot?: boolean;
}

export type Stage = 'choice' | 'reveal' | 'turn' | 'squeeze' | 'river' | 'result';

export interface BoardResult {
  /** このボードを選んだ人 */
  chosenBy: Uid[];
  /** 勝者(選んだ人が 1 人ならその人) */
  winners: Uid[];
  /** このボードの取り分(ポット ÷ Choice されたボード数) */
  share: number;
  /** 選んだ人ごとの役名(2 人以上のボードのみ) */
  hands: Record<Uid, string>;
}

export interface AmuHand {
  no: number;
  stage: Stage;
  order: Uid[];
  names: Record<Uid, string>;
  boardCount: number;
  /** 公開済みのカード(ボードごとに「7h 2d 5s」のように空白でつないだ文字列)。Firestore は配列の入れ子を保存できないため */
  boards: string[];
  pot: number;
  stageAt: number;
  deadline: number | null;
  /** 確定済みかどうか(選んだボードは公開まで見えない) */
  confirmed: Record<Uid, boolean>;
  /** 全員のハンドの公開が終わった */
  revealDone?: boolean;
  /** 公開後(1 人ずつ増えていく) */
  choices?: Record<Uid, number>;
  shown?: Record<Uid, string[]>;
  results?: BoardResult[];
  /** そのハンドで受け取った点(アンティは含まない) */
  payouts?: Record<Uid, number>;
  /** 時間切れ・切断でホストが決めた人 */
  auto?: Record<Uid, boolean>;
  /** いま 1 枚開いたボード(ターン・リバー) */
  focus?: number;
  /** カードが開いた瞬間のヒット演出(ホストが判定して全員に配る) */
  fx?: { id: string; at: number; items: MomentItem[] } | null;
  /** ポット全体を 1 人で獲得した人(スクープ) */
  scoop?: Uid | null;
  /** リバーのスクイーズ(ターンまで開いた時点で、リバー次第で勝者が変わるボードがあるときだけ) */
  squeeze?: { deadline: number; who: Record<Uid, number>; done: Record<Uid, boolean> } | null;
}

export interface AmuTable {
  game: 'amu';
  hostId: Uid;
  gameId: string;
  /** Firestore のルール上、参加を許すため常に 'waiting' */
  status: 'waiting';
  /** closed = ホストがテーブルを閉じた(最終結果を表示する) */
  phase: 'lobby' | 'playing' | 'paused' | 'closed';
  players: Record<Uid, AmuPlayer>;
  hand: AmuHand | null;
  handCount: number;
  updatedAt?: unknown;
}

export interface ChoiceDoc {
  gameId: string;
  handNo: number;
  board: number;
  final: boolean;
}
export interface TopupDoc {
  gameId: string;
  seq: number;
  amount: number;
}
export interface ActionDoc {
  choice?: ChoiceDoc;
  topup?: TopupDoc;
  /** スクイーズでめくりきった */
  sq?: { gameId: string; handNo: number };
}

/** ボードのカードを、保存用の文字列にする / 元に戻す */
export const packBoard = (cards: readonly string[]): string => cards.join(' ');
export const unpackBoard = (s: string): string[] => s.split(' ').filter(Boolean);

export const netOf = (p: AmuPlayer, start: number) => p.stack - start - p.added;

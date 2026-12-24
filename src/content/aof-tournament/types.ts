export type Uid = string;
export type CardStr = string;

export interface BlindSettings {
  mode: 'normal' | 'dynamic';
  levelSec: number;
  /** 各レベルの SB(BB = SB × 2) */
  levels: number[];
  /** ダイナミックブラインドの平均スタック(BB) */
  n: number;
}

export interface PlayerPub {
  uid: Uid;
  name: string;
  seat: number;
  stack: number;
  rank: number | null;
  joinedAt: number;
  /** 切断後、最初の手番(10秒)を消費済みか */
  discUsed?: boolean;
  /** ホストが操作する bot */
  isBot?: boolean;
}

export type Act = 'fold' | 'allin' | 'skip';
export type Stage = 'action' | 'reveal' | 'flop' | 'turn' | 'squeeze' | 'river' | 'result';

export type MomentKind =
  | 'pair' | 'twopair' | 'trips' | 'set' | 'straight' | 'flush'
  | 'fullhouse' | 'quads' | 'straightflush' | 'royal';

export interface MomentItem {
  kind: MomentKind;
  uid: Uid;
}

export interface PotPub {
  amount: number;
  eligible: Uid[];
  winners: Uid[];
}

export interface HandResultPub {
  /** 役名(ショーダウンのみ) */
  handName?: string;
  won: number;
}

export interface HandPub {
  no: number;
  stage: Stage;
  button: number;
  sb: number | null;
  bb: number;
  sbAmt: number;
  bbAmt: number;
  level: number | null;
  /** ブラインド支払い前のスタック(= 参加プレイヤー) */
  startStacks: Record<Uid, number>;
  order: Uid[];
  turn: number;
  actor: Uid | null;
  turnStart: number | null;
  deadline: number | null;
  quick: boolean;
  bets: Record<Uid, number>;
  acts: Record<Uid, Act>;
  board: CardStr[];
  shown: Record<Uid, CardStr[]>;
  /** 結果が出たあと、フォールドしたプレイヤーが自分で公開したハンド */
  foldShown?: Record<Uid, CardStr[]>;
  pots: PotPub[];
  refund: { uid: Uid; amount: number } | null;
  results: Record<Uid, HandResultPub>;
  squeeze: { deadline: number; done: Record<Uid, boolean> } | null;
  showdown: boolean;
  stageAt: number;
  /** ボードが開いた瞬間の演出(ホストが判定して全員に配る) */
  fx?: { id: string; at: number; items: MomentItem[] } | null;
}

export interface TableDoc {
  hostId: Uid;
  gameId: string;
  status: 'waiting' | 'playing' | 'paused' | 'finished';
  settings: BlindSettings;
  players: Record<Uid, PlayerPub>;
  hand: HandPub | null;
  clock: { elapsedMs: number; since: number } | null;
  startPlayers: number;
  totalChips: number;
  handCount: number;
  updatedAt?: unknown;
}

export interface HandRecord {
  gameId: string;
  no: number;
  sbAmt: number;
  bbAmt: number;
  startStacks: Record<Uid, number>;
  acts: Record<Uid, Act>;
  bets: Record<Uid, number>;
  board: CardStr[];
  shown: Record<Uid, CardStr[]>;
  pots: PotPub[];
  refund: { uid: Uid; amount: number } | null;
  results: Record<Uid, HandResultPub>;
  names: Record<Uid, string>;
  button: number;
  seats: Record<Uid, number>;
}

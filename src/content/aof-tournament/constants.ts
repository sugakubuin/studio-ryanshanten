/** 仕様 4.7 の表示時間(仮)ほか、調整が必要な値はここに集約する。 */
export const START_STACK = 60000;
export const MAX_PLAYERS = 6;
export const MIN_PLAYERS = 2;

export const ACTION_MS = 10_000;
export const QUICK_FOLD_MS = 1_000;
/** ネットワーク遅延の猶予(ホストのタイマーのみ。締め切り判定は送信時刻で行う) */
export const DEADLINE_GRACE_MS = 600;

export const REVEAL_TO_FLOP_MS = 2_000;
export const STREET_MS = 1_500;
export const RESULT_MS = 4_000;
export const FOLD_WIN_RESULT_MS = 2_500;
export const SQUEEZE_MS = 10_000;
/** 全員が絞り終わってから、絞ったカードを見せておく時間 */
export const SQUEEZE_HOLD_MS = 1_000;
/** ブラインド支払い〜アクション開始までの演出時間(配札) */
export const DEAL_MS = 1_200;

export const WARN_SEC = 3;
export const BAR_ORANGE_AT = 0.5;
export const BAR_RED_AT = 0.2;

export const STALE_TABLE_MS = 24 * 60 * 60 * 1000;

export const DEFAULT_LEVEL_SEC = 180;
export const DEFAULT_LEVELS = [
  2000, 2500, 3000, 4000, 5000, 6000, 8000, 10000, 15000, 20000, 30000, 40000,
];
export const DEFAULT_DYNAMIC_N = 10;

export const LIMITS = {
  levelSecMin: 30,
  levelSecMax: 600,
  levelsMin: 1,
  levelsMax: 30,
  nMin: 1,
  nMax: 100,
  nameMax: 12,
};

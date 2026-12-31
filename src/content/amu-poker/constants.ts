export const ANTE = 600;
export const START_STACK = 10000;
/** チップを追加できるのは、持ち点がこれ以下のとき */
export const TOPUP_BELOW = 5000;
/** 追加後の持ち点の上限 */
export const STACK_CAP = 10000;
export const UNIT = 10;
export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 6;

export const CHOICE_MS = 30_000;
/** 全員確定してから公開までの間 */
export const CONFIRM_HOLD_MS = 600;
/** フロップで、プレイヤーのハンドを 1 人ずつ公開する間隔 */
export const REVEAL_STEP_MS = 900;
/** 全員の公開が終わってから、ターンに進むまで */
export const REVEAL_HOLD_MS = 1_500;
/** ターン・リバーを、ボードごとに 1 枚ずつ開く間隔 */
export const STEP_MS = 1_400;
/** 最後のカードを開いてから、結果に進むまで */
export const FINISH_HOLD_MS = 1_800;
/** スクープの演出のぶん、結果の表示を延ばす */
export const SCOOP_EXTRA_MS = 4_000;
export const RESULT_MS = 8_000;
export const NAME_MAX = 12;
export const STALE_TABLE_MS = 24 * 60 * 60 * 1000;
/** リバーのスクイーズの制限時間 */
export const SQUEEZE_MS = 10_000;
/** 全員がめくりきってから、リバーを開くまで(めくったカードを見せる時間) */
export const SQUEEZE_HOLD_MS = 1_000;

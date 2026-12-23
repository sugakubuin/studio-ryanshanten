import { DEFAULT_LEVELS, LIMITS } from '../constants';
import { defaultSettings, validateSettings } from '../logic/blinds';
import { chipText } from '../logic/format';
import type { BlindSettings } from '../types';

const lenText = (sec: number) => (sec >= 60 && sec % 60 === 0 ? `${sec / 60} 分` : `${sec} 秒`);

export function BlindSummary({ settings }: { settings: BlindSettings }) {
  if (settings.mode === 'dynamic') {
    return (
      <p className="aof-note">
        <b>Dynamic blinds</b>: 平均スタックが常に <b>{settings.n} BB</b> になるよう、脱落に合わせて Blinds が上がります。
      </p>
    );
  }
  const half = Math.ceil(settings.levels.length / 2);
  return (
    <div>
      <p className="aof-note">
        <b>Regular blinds</b>: {lenText(settings.levelSec)}ごとにレベルアップ
      </p>
      <div className="aof-levels">
        {[settings.levels.slice(0, half), settings.levels.slice(half)].map((col, c) => (
          <ol key={c} start={c === 0 ? 1 : half + 1}>
            {col.map((sb, i) => (
              <li key={i} className="tnum">
                <span>Lv {c * half + i + 1}</span>
                <span>BB {chipText(sb * 2)}</span>
              </li>
            ))}
          </ol>
        ))}
      </div>
    </div>
  );
}

interface Props {
  value: BlindSettings;
  onChange: (s: BlindSettings) => void;
}

/** ホスト用。値は親が持ち、検証結果は下に表示する(保存は親のボタンで行う)。 */
export function BlindEditor({ value: s, onChange }: Props) {
  const { errors, warnings } = validateSettings(s);
  const num = (v: string) => (v === '' ? NaN : Number(v));
  const setS = onChange;
  /** 入力は BB。保存形式の SB は BB ÷ 2(奇数なら小数になり、検証でエラーになる)。 */
  const setLevelBB = (i: number, bb: number) => setS({ ...s, levels: s.levels.map((x, j) => (j === i ? bb / 2 : x)) });

  return (
    <div className="aof-editor">
      <div className="aof-seg" role="group" aria-label="Blinds の種類">
        <button type="button" aria-pressed={s.mode === 'dynamic'} onClick={() => setS({ ...s, mode: 'dynamic' })}>
          Dynamic
        </button>
        <button type="button" aria-pressed={s.mode === 'normal'} onClick={() => setS({ ...s, mode: 'normal' })}>
          Regular
        </button>
      </div>

      {s.mode === 'dynamic' ? (
        <>
        <p className="aof-note aof-dyn-desc">
          <b>Dynamic blinds</b> は、時間ではなく脱落に合わせて Blinds が上がる方式です。ハンドの開始時に、残りプレイヤーの平均スタックがちょうど設定した BB 数になるよう、SB と BB を毎回計算します。プレイヤーが脱落して残り人数が減るほど、Blinds は大きくなります。
        </p>
        <label className="aof-field">
          <span>平均スタック (BB)</span>
          <input
            type="number"
            min={LIMITS.nMin}
            max={LIMITS.nMax}
            value={Number.isNaN(s.n) ? '' : s.n}
            onChange={(e) => setS({ ...s, n: num(e.target.value) })}
          />
          <small>SB = ceil(総チップ ÷ (2 × n × 残り人数))、BB = SB × 2</small>
        </label>
        </>
      ) : (
        <>
          <label className="aof-field">
            <span>1 レベルの長さ (秒)</span>
            <input
              type="number"
              min={LIMITS.levelSecMin}
              max={LIMITS.levelSecMax}
              value={Number.isNaN(s.levelSec) ? '' : s.levelSec}
              onChange={(e) => setS({ ...s, levelSec: num(e.target.value) })}
            />
            <small>{LIMITS.levelSecMin}〜{LIMITS.levelSecMax} 秒</small>
          </label>
          <div className="aof-level-rows">
            {s.levels.map((sb, i) => (
              <div className="aof-level-row" key={i}>
                <span className="tnum">Lv {i + 1}</span>
                <input
                  type="number"
                  min={2}
                  step={2}
                  value={Number.isNaN(sb) ? '' : sb * 2}
                  onChange={(e) => setLevelBB(i, num(e.target.value))}
                  aria-label={`Lv ${i + 1} の BB`}
                />
                <span className="tnum aof-level-bb">SB {Number.isFinite(sb) ? chipText(sb) : '–'}</span>
                <button
                  type="button"
                  className="aof-icon-btn"
                  aria-label={`Lv ${i + 1} を削除`}
                  disabled={s.levels.length <= LIMITS.levelsMin}
                  onClick={() => setS({ ...s, levels: s.levels.filter((_, j) => j !== i) })}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          <div className="aof-row">
            <button
              type="button"
              className="aof-btn aof-btn--ghost"
              disabled={s.levels.length >= LIMITS.levelsMax}
              onClick={() => {
                const last = s.levels[s.levels.length - 1] ?? 1000;
                setS({ ...s, levels: [...s.levels, Math.ceil(last * 1.25)] });
              }}
            >
              + ADD LEVEL
            </button>
            <button
              type="button"
              className="aof-btn aof-btn--ghost"
              onClick={() => setS({ ...s, levelSec: defaultSettings().levelSec, levels: DEFAULT_LEVELS.slice() })}
            >
              RESET
            </button>
          </div>
        </>
      )}

      {errors.map((e) => (
        <p key={e} className="aof-error">
          {e}
        </p>
      ))}
      {warnings.map((w) => (
        <p key={w} className="aof-warn">
          ⚠ {w}
        </p>
      ))}
    </div>
  );
}

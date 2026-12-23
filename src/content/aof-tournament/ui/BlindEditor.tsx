import { useEffect, useRef, useState } from 'react';
import { DEFAULT_LEVELS, LIMITS } from '../constants';
import { defaultSettings, validateSettings } from '../logic/blinds';
import { chipText } from '../logic/format';
import type { BlindSettings } from '../types';

export function BlindSummary({ settings }: { settings: BlindSettings }) {
  if (settings.mode === 'dynamic') {
    return (
      <p className="aof-note">
        <b>Dynamic blinds</b> — average stack stays at <b>{settings.n} BB</b>. Blinds rise as players bust.
      </p>
    );
  }
  return (
    <div>
      <p className="aof-note">
        <b>Regular blinds</b> — {settings.levelSec >= 60 && settings.levelSec % 60 === 0 ? `${settings.levelSec / 60} min` : `${settings.levelSec} s`} per level
      </p>
      <ol className="aof-levels">
        {settings.levels.map((sb, i) => (
          <li key={i} className="tnum">
            <span>Lv {i + 1}</span>
            <span>
              {chipText(sb)} / {chipText(sb * 2)}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

interface Props {
  initial: BlindSettings;
  onChange: (s: BlindSettings) => void;
}

/** ホスト用。入力のたびに検証し、有効なときだけ保存する。 */
export function BlindEditor({ initial, onChange }: Props) {
  const [s, setS] = useState<BlindSettings>(initial);
  const first = useRef(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { errors, warnings } = validateSettings(s);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (errors.length) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => onChange(s), 350);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s]);

  const num = (v: string) => (v === '' ? NaN : Number(v));
  const setLevel = (i: number, v: number) => setS({ ...s, levels: s.levels.map((x, j) => (j === i ? v : x)) });

  return (
    <div className="aof-editor">
      <div className="aof-seg" role="group" aria-label="Blind type">
        <button type="button" aria-pressed={s.mode === 'normal'} onClick={() => setS({ ...s, mode: 'normal' })}>
          Regular
        </button>
        <button type="button" aria-pressed={s.mode === 'dynamic'} onClick={() => setS({ ...s, mode: 'dynamic' })}>
          Dynamic
        </button>
      </div>

      {s.mode === 'dynamic' ? (
        <label className="aof-field">
          <span>Average stack (BB)</span>
          <input
            type="number"
            min={LIMITS.nMin}
            max={LIMITS.nMax}
            value={Number.isNaN(s.n) ? '' : s.n}
            onChange={(e) => setS({ ...s, n: num(e.target.value) })}
          />
          <small>SB = ceil(total chips ÷ (2 × n × players left))</small>
        </label>
      ) : (
        <>
          <label className="aof-field">
            <span>Level length (seconds)</span>
            <input
              type="number"
              min={LIMITS.levelSecMin}
              max={LIMITS.levelSecMax}
              value={Number.isNaN(s.levelSec) ? '' : s.levelSec}
              onChange={(e) => setS({ ...s, levelSec: num(e.target.value) })}
            />
            <small>30 s – 60 min</small>
          </label>
          <div className="aof-level-rows">
            {s.levels.map((sb, i) => (
              <div className="aof-level-row" key={i}>
                <span className="tnum">Lv {i + 1}</span>
                <input
                  type="number"
                  min={1}
                  value={Number.isNaN(sb) ? '' : sb}
                  onChange={(e) => setLevel(i, num(e.target.value))}
                  aria-label={`Level ${i + 1} small blind`}
                />
                <span className="tnum aof-level-bb">BB {Number.isFinite(sb) ? chipText(sb * 2) : '–'}</span>
                <button
                  type="button"
                  className="aof-icon-btn"
                  aria-label={`Delete level ${i + 1}`}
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
              + Add level
            </button>
            <button
              type="button"
              className="aof-btn aof-btn--ghost"
              onClick={() => setS({ ...s, levelSec: defaultSettings().levelSec, levels: DEFAULT_LEVELS.slice() })}
            >
              Reset to default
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

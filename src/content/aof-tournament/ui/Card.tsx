import type { CSSProperties } from 'react';

/** 4色デック: スペード黒、ハート赤、ダイヤ青、クラブ緑。内部の T は「10」と表示する。 */
const SUIT_GLYPH: Record<string, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
const SUIT_CLASS: Record<string, string> = { s: 'spade', h: 'heart', d: 'diamond', c: 'club' };

export function rankLabel(card: string): string {
  return card[0] === 'T' ? '10' : card[0];
}

interface CardProps {
  /** 2文字のカード。null/undefined なら裏面 */
  card?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'mine' | 'oth' | 'big' | 'hero' | 'xl';
  /** true にすると裏→表のフリップアニメーション */
  flip?: boolean;
  className?: string;
  style?: CSSProperties;
  dim?: boolean;
  hit?: boolean;
}

export function Card({ card, size = 'md', flip, className = '', style, dim, hit }: CardProps) {
  const cls = `aof-card aof-card--${size} ${className} ${dim ? 'is-dim' : ''} ${hit ? 'is-hit' : ''}`;
  if (!card) {
    return (
      <span className={`${cls} aof-card--back`} style={style} aria-label="Face-down card">
        <span className="aof-card__pattern" />
      </span>
    );
  }
  const suit = card[1];
  return (
    <span
      className={`${cls} aof-card--face aof-suit-${SUIT_CLASS[suit]} ${flip ? 'is-flip' : ''}`}
      style={style}
      aria-label={`${rankLabel(card)} of ${SUIT_CLASS[suit]}s`}
    >
      <span className="aof-card__rank">{rankLabel(card)}</span>
      <span className="aof-card__suit">{SUIT_GLYPH[suit]}</span>
    </span>
  );
}

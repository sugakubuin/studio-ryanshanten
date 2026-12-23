import type { ReactNode } from 'react';

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** 中身が変わっても大きさを変えない(高さを固定する) */
  fixed?: boolean;
}

/** 画面全体に重ねるモーダル。背景のタップで閉じる。 */
export function Dialog({ title, onClose, children, footer, fixed }: Props) {
  return (
    <div className="aof-dialog" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className={`aof-dialog__sheet ${fixed ? 'is-fixed' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="aof-dialog__head">
          <h3>{title}</h3>
          <button type="button" className="aof-icon-btn" aria-label="閉じる" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="aof-dialog__body">{children}</div>
        {footer ? <div className="aof-dialog__foot">{footer}</div> : null}
      </div>
    </div>
  );
}

import { Dialog } from './Dialog';

export type ExitReason = 'kicked' | 'closed';

const TEXT: Record<ExitReason, { title: string; text: string }> = {
  kicked: { title: 'Table から外されました', text: 'ホストにキックされたため、Table から退出しました。' },
  closed: { title: 'Table が閉じられました', text: 'ホストが Table を閉じたため、ゲームは終了しました。' },
};

/** キックされた/テーブルが閉じられたあと、トップに戻ったときに出す通知。 */
export function ExitNoticeDialog({ reason, onClose }: { reason: ExitReason; onClose: () => void }) {
  return (
    <Dialog
      title={TEXT[reason].title}
      onClose={onClose}
      footer={
        <button type="button" className="aof-btn aof-btn--accent" onClick={onClose}>
          OK
        </button>
      }
    >
      <p className="aof-note">{TEXT[reason].text}</p>
    </Dialog>
  );
}

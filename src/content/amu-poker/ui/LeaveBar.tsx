import { useState } from 'react';
import { Dialog } from '../../aof-tournament/ui/Dialog';
import { START_STACK } from '../constants';
import { closeTable, leaveTable } from '../net/tableApi';

/** ゲーム中に Table から抜ける(ホストは Table を閉じる)ための、小さなボタンと確認。 */
export function LeaveBar({ tableKey, uid, isHost, onLeft, onLeaving, onClosing }: { tableKey: string; uid: string; isHost: boolean; onLeft: () => void; onLeaving: () => void; onClosing: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const leave = async () => {
    setBusy(true);
    if (isHost) {
      // 進行を止めてから閉じる。みんなに最終結果(純増減の表)が表示される
      onClosing();
      try {
        await closeTable(tableKey);
      } catch {
        /* 失敗しても、結果は各自の画面で見られる */
      }
      return;
    }
    onLeaving();
    try {
      await leaveTable(uid, tableKey, false);
    } catch {
      /* 失敗しても画面は戻す */
    }
    onLeft();
  };
  return (
    <>
      <button type="button" className="aof-btn aof-btn--danger amu-leave" onClick={() => setOpen(true)}>
        {isHost ? 'CLOSE TABLE' : 'LEAVE TABLE'}
      </button>
      {open ? (
        <Dialog
          title={isHost ? 'Close Table' : 'Leave Table'}
          onClose={() => setOpen(false)}
          footer={
            <>
              <button type="button" className="aof-btn aof-btn--ghost" onClick={() => setOpen(false)}>
                CANCEL
              </button>
              <button type="button" className="aof-btn aof-btn--danger" disabled={busy} onClick={leave}>
                {isHost ? 'CLOSE' : 'LEAVE'}
              </button>
            </>
          }
        >
          <p className="aof-note">
            {isHost
              ? 'テーブルを閉じると、ゲームが終わり、全員に純増減の表が表示されます。よろしいですか？'
              : 'Table から抜けます。持ち点は失われ、あとから入り直すと ' + START_STACK.toLocaleString('en-US') + ' pt からになります。よろしいですか？'}
          </p>
        </Dialog>
      ) : null}
    </>
  );
}

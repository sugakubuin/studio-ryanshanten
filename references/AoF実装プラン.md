# AoF トーナメント 実装プラン

仕様: `AoFトーナメント仕様.md`。サイト内作品(`hosting: 'internal'`)として `/works/aof-tournament` に追加する。

## 1. 前提と判断

| 項目 | 方針 |
|---|---|
| 配置 | `src/content/aof-tournament/`。`works.ts` と `registry.ts`(lazy)に登録。Firebase と本作品のコードは別チャンクになり、他ページに影響しない |
| Hosting | 既存サイトは Netlify で配信中のため、Firebase Hosting は使わない(Firestore / Realtime Database / 匿名認証のみ) |
| `Card.jsx` | リポジトリに存在しないため、`Card.tsx` を新規作成。4色デック、`T` は「10」表示 |
| テスト | `vitest` を追加し、仕様 9 章の項目を純ロジックでテストする |
| 設定値 | Firebase の設定は `VITE_FIREBASE_*` 環境変数。未設定ならセットアップ案内を画面に出す |

## 2. ディレクトリ構成

```
src/content/aof-tournament/
  index.tsx            エントリ(認証 → 画面遷移)
  constants.ts         時間・スタック・色などの定数(仮値はここに集約)
  types.ts             Firestore ドキュメントの型
  logic/               純ロジック(UI・Firebase 非依存、テスト対象)
    cards.ts           山札・Fisher–Yates・crypto 乱数
    evaluate.ts        7枚役判定・役名
    blinds.ts          レベル表・ダイナミック・入力検証
    positions.ts       ボタン/SB/BB(デッドボタン、ヘッズアップ)
    pots.ts            超過返却・サイドポット・配分
    hand.ts            ハンド進行(ブラインド徴収・行動順・自動スキップ・アクション適用)
    ranking.ts         脱落順位
    equity.ts          勝率(全列挙/モンテカルロ)
    squeeze.ts         リバーのスクイーズ判定・Win/Chop/Lose のリバー一覧
    moments.ts         ヒット演出の判定・演出時間(待機の延長)
    bot.ts             Bot の押し引き判断
    format.ts          BB 表示
  engine/hostEngine.ts ホストの進行(配札・タイマー・切断・再開・ハンド記録)
  net/                 firebase.ts / tableApi.ts(作成・参加・退出・キック・Bot追加・設定・開始・再戦) / hooks.ts / presence.ts / localSim.ts(オフラインデモ用のホスト)
  workers/equity.worker.ts
  ui/                  Home / Lobby(設定モーダル・キック・Bot追加) / BlindEditor / Dialog / Game / Card / PeelCard・squeeze/(立体スクイーズ) / MomentFx(ヒット演出) / Result(GAME SET) / History / Demo・FlowDemo・FxGallery(デモ) / sfx / Confetti / aof.css
```

## 3. 実装ステップ

1. **ロジック層 + テスト**(cards → evaluate → blinds → positions → pots → hand → ranking → equity → squeeze)
2. **Firebase 層**: 初期化、匿名認証、サーバー時刻オフセット、presence(`onDisconnect`)、テーブル作成/参加/退出/開始/再戦(トランザクション)
3. **ホストエンジン**: ハンド開始 → アクション受付(ハンド番号・手番番号照合、締め切り判定)→ 切断時の短縮フォールド → ショーダウン各段階 → スクイーズ → 配分 → 脱落/終了判定 → 次ハンド。ホスト復帰時は保存状態から再開
4. **UI**: ホーム → ロビー(設定モーダル)→ ゲーム(縦持ち基準、レーシングトラック型テーブル)→ GAME SET → 履歴。演出・効果音(WebAudio 合成、ミュート可)
5. **セキュリティルール**: `firestore.rules` / `database.rules.json` を作成(他人の手札・山札を読めない)
6. **サイト統合**: `works.ts` / `registry.ts` 登録、`npm run build` と `vitest` で検証
7. **ユーザー作業手順書**: `references/AoF_Firebaseセットアップ手順.md`

## 4. データ設計の補足(仕様 6 章への具体化)

- `tables/{key}`: `hostId, gameId, status, settings, players{uid→…}, hand, clock, startPlayers, totalChips, updatedAt`
  - `players` は uid をキーにしたマップ(参加・退出時に本人の項目だけ書き換えられるようルールで制限)
  - `gameId` は新規ゲーム・再戦ごとに採番。履歴・アクション・手札の古い残骸と混ざらないようにする
- `actions/{uid}`: `act{gameId,handNo,turn,type}`、スクイーズ完了は `sq{gameId,handNo}`(サーバー時刻 `at` 付き)
- `holeCards/{uid}`: `hands{ハンド番号→カード}`。`squeeze/{uid}`: `{gameId,handNo,card}`
- 締め切りはサーバー時刻(RTDB の `.info/serverTimeOffset` で補正)のミリ秒で保持
- ホストの切断中の経過時間は、RTDB `leftAt/{key}/{uid}` に `onDisconnect` でサーバー時刻を書いておき、復帰時にブラインドの時計から差し引く

## 5. 仕様の解釈(曖昧だった点)

- 勝率の「メインポットの取り分」: アクティブ全員が獲得権を持つ最初のポットを対象にする
- 勝者確定でないポットが1つでもあればスクイーズ発生(単独勝ち/チョップが変わる場合を含む)
- 勝利が決まった後のフォールド勝ちの結果表示時間は 2.5 秒(定数 `FOLD_WIN_RESULT_MS`)
- 切断で自動フォールドされた手番の「1秒」は、手番開始からの経過(バー非表示)

## 6. 実装状況(2026-12-23 時点)

- 実装済み: 上記ステップ 1〜6 すべて。`npm run build` 成功、`npx vitest run` で 48 件パス(役判定、ポット、ボタン移動、順位、ブラインド、スクイーズ、ヒット演出、Bot の判断、ランダムトーナメントでのチップ保存)
- 仕様からの追加・変更(現行仕様。`AoFトーナメント仕様.md` に反映済み)
  - ロビー: ブラインドは歯車ボタンのモーダルで設定(BB 入力)。ホストはキック・Bot 追加・テーブルを閉じる、ゲストは退出ボタン
  - Bot: `PlayerPub.isBot`。ホストの端末が操作し、常にオンライン扱い
  - 画面: 作品ページは全画面表示(`fullscreen: true`)。レーシングトラック型テーブル、人数別の固定席配置、ボード下に平均スタックと順位、GAME SET は順位のみ
  - スクイーズ: `references/squeeze` の canvas カードで立体的にめくる。ボード・全員の手札・Win/Chop/Lose を表示。全員完了後に 1 秒表示してからリバー公開
  - 演出: ヒット演出 10 種(勝率逆転の COMEBACK 演出は削除)。演出中は次のボードまでの待機を延長
  - 画面の文章は日本語、ポーカー用語や簡単な単語は英語のまま
- オフラインデモ(Firebase を使わない): ホーム画面の下のボタンから、Bot 対戦、ホスト/ゲストのロビー、GAME SET、演出確認を開ける。URL では `?demo=N`(Bot 数)、`?flow=host|guest`(`&at=lobby`、`&modal=blinds`)、`?result=1`、`?fx=1`
- 未検証: 実際の Firebase に接続した通信(Firestore ルール、`onDisconnect`、ホスト再開、本番での Bot 進行)、実機のタッチ操作。`references/AoF_Firebaseセットアップ手順.md` の完了後に、2 ウィンドウで通し確認が必要
- 追加ファイル: `firestore.rules` / `database.rules.json` / `firebase.json` / `.env.example`

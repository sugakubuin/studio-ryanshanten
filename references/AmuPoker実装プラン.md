# Amu Poker 実装プラン

ルールは `references/amu-poker-rules.md`。UI の基本方針は AoF Tournament と同じ(ダークな配色・スマホ縦向き・全画面・Table key で入る・ホスト端末が進行役)。

## 1. 方針

| 項目 | 内容 |
|---|---|
| 収録 | `works.ts` に `amu-poker`(internal / fullscreen)、`registry.ts` に lazy 登録 |
| 置き場所 | `src/content/amu-poker/`。AoF の Firebase 接続・Card・Dialog・TurnBar・効果音・役判定・CSS を import して流用する |
| 通信 | AoF と同じ Firebase プロジェクト・同じ `tables/{key}` コレクション。**セキュリティルールの変更は不要**(テーブルの `status` は常に `waiting` のままにし、独自の `phase` で進行を表す。これでゲーム中の途中参加もルール上許可される) |
| 区別 | テーブルに `game: 'amu'` を持たせ、AoF 側の参加処理は Amu の Table key を弾く(逆も同様) |
| 進行役 | ホストの端末(AoF と同じ)。配札・Choice の確定・ランダム Choice・分配・端数・制限時間はホストが行う |
| 秘匿(ルール 11) | 手札は `holeCards/{uid}`(本人とホストだけ読める)。Choice は `actions/{uid}`(本人とホストだけ)。他人の手札と Choice は、全員が確定してから `hand.shown` / `hand.choices` に載せて初めて公開する。ターン・リバーのカードもホストだけが持ち、開くときに公開する |

## 2. ファイル構成

```
src/content/amu-poker/
  index.tsx            画面の切り替え(Home / Lobby / Game)、キック・閉鎖の通知、クリック音
  types.ts             AmuTable / AmuHand / AmuPlayer …
  constants.ts         ANTE=600、START=10000、制限時間など
  logic/payout.ts      ボード数・ポット等分・端数配分・勝者判定(純ロジック)
  logic/bot.ts         bot の Choice
  logic/__tests__/     ルールの例(§8.1 の端数、§9 の分配)を含むテスト
  engine/hostEngine.ts 進行(開始・Choice・公開・分配・切断・中断・チップ追加)
  net/tableApi.ts      作成・参加・退出・キック・bot・開始・Choice 送信・チップ追加申請
  net/hooks.ts         テーブル・自分の手札・自分の申請の購読
  ui/Home.tsx Lobby.tsx Game.tsx Standings.tsx amu.css
```

## 3. データモデル

- `tables/{key}`: `game:'amu'`, `hostId`, `gameId`, `status:'waiting'`(固定), `phase:'lobby'|'playing'|'paused'`, `players`, `hand`, `handCount`
- `players[uid]`: `name, seat, stack(持ち点), added(追加したチップの合計), topSeq(処理済みの追加申請), isBot, joinedAt`。純増 = `stack − 10000 − added`
- `hand`: `no, stage('choice'|'reveal'|'turn'|'river'|'result'), order(参加者), boards(公開済みのカード), pot, deadline, confirmed(確定済みか), choices/shown(公開後), results, payouts, names`
- `holeCards/{uid}`、`private/hand`(再開用に、手札と全ボードをホストだけが保存)、`actions/{uid}`(`choice{board,final}` と `topup{amount,seq}`)

## 4. ホストの進行

1. ハンド開始: 保留中のチップ追加を反映 → 接続中で持ち点 600 以上の人を参加者にする。3 人未満なら `paused`(3 人以上になったら自動で再開)
2. 600 点のアンティを徴収、シャッフル、手札 2 枚、ボードのフロップを公開(3 人 = 2 ボード、4〜6 人 = 3 ボード)
3. Choice(30 秒): 仮 Choice は何度でも変更可、確定後は変更不可。全員確定したら即進行。時間切れ・切断は、仮 Choice があればそれ、なければ等確率でランダム
4. 公開: フロップで、手札と Choice を 1 人ずつ(席順に)公開し、全員が終わってから勝率とフロップのヒットを出す → ターンとリバーを、ボードごとに 1 枚ずつ開く(上段ターン → 中段ターン → 下段ターン → 上段リバー …)。開くたびに、そのボードを選んだ人のヒット(ペア〜ロイヤルフラッシュ)を判定して演出を出し、そのぶん待つ
5. スクープ(ポット全体を 1 人で獲得)のときは、大きな演出を出し、結果の表示を延ばす
6. 分配: ポットを Choice されたボード数で等分 → 各ボードの勝者で等分(1 人のボードはその人が勝ち)。10 点未満の端数は、勝者の中から別々の人にランダムで 10 点ずつ
7. 結果表示のあと、次のハンドへ。チップ追加(5000 点以下のとき、10000 点まで。10 点単位)はハンド終了後に反映し、その時点で 5000 点を超えていたら取り消す
8. 切断・途中退出・途中参加は、ハンドの途中では持ち点の合計がずれないよう、ハンド終了時に整理する

## 5. 画面

- Home: Player name、CREATE TABLE、Table key で JOIN
- Lobby: Table key、Players(キック・+ ADD BOT)、START(3 人以上)、CLOSE TABLE / LEAVE TABLE
- Game: 上部にハンド番号・アンティ、ボードの上にポット、制限時間バー、ボード(タップで仮 Choice)、プレイヤー一覧(確定済みの印。公開後は勝率と、争っているポット)、自分の手札、LOCK。ボード名は上段・中段・下段(3 人のときは中段なし)。公開後は全員の手札・選んだボード・役・獲得点。ランキング(純増順)、チップ追加、ミュート
- 途中参加者・持ち点不足の人は観戦(次のハンドから参加)

## 5.5 リバーのスクイーズ(追加)

- ターンが全ボードで開いたあと、`analyzeBoardRivers`(`logic/squeeze.ts`)で、2 人以上が選んだボードごとにリバー候補の勝者を求める。AoF の `needsSqueeze` で、勝者が変わるボードだけを対象にする。
- 対象のボードを選んだ人(Bot を除く)に、`squeeze/{uid}` へ、自分のボードのリバーを書く(本人とホストだけが読める)。stage は `squeeze`、`hand.squeeze` に締切・対象者(`who`: uid → ボード番号)・めくり終わり(`done`)を持つ。
- めくり終わりは、AoF と同じ `actions/{uid}.sq` で受ける。全員がめくりきるか、10 秒で、1 秒の保持のあと、通常のリバー公開(1 枚ずつ)へ進む。
- 画面は、AoF の `PeelCard`(立体のスクイーズ)と、`aof-squeeze` のスタイルを流用する。Win / Chop / Lose の一覧は 15 枚以下で具体的に、それ以上は枚数だけ。
- Firebase のルールは、既存の `squeeze/{uid}` のものをそのまま使う(変更なし)。

## 6. 作業順

1. 純ロジックとテスト → 2. API・フック → 3. ホストエンジン → 4. 画面 → 5. 登録・AoF 側のガード → 6. 型チェック・ビルド・テスト


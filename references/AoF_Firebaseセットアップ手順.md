# AoF トーナメント Firebase セットアップ手順(あなたが行う操作)

コードの実装は完了しています。ゲームを実際に動かすには、以下の **Firebase の設定をあなたの手で行う** 必要があります。上から順に実施してください(所要 15〜20 分)。

> サイトは Netlify で配信するため、**Firebase Hosting は使いません**。使うのは「匿名認証」「Firestore」「Realtime Database」の3つだけです。

---

## 1. Firebase プロジェクトを作る

1. ブラウザで https://console.firebase.google.com/ を開き、Google アカウントでログインする。
2. 「プロジェクトを追加」(または「Create a project」)をクリック。
3. プロジェクト名に好きな名前(例: `studio-ryanshanten-aof`)を入力 → 「続行」。
4. 「Google アナリティクスを有効にする」は **オフ** のままでよい → 「プロジェクトを作成」。
5. 作成完了後「続行」を押してプロジェクトのトップへ進む。

料金プランは **Spark(無料)のままで動きます**。Firestore の無料枠は書き込み 2 万回/日です。1 トーナメント(約 100 ハンド)で数千回書き込むので、1 日に何本も遊ぶ場合は超える可能性があります。超えたら Blaze プランへの切り替えを検討してください。

---

## 2. 匿名認証を有効にする

1. 左メニュー「構築」→「Authentication」→「始める」をクリック。
2. 「Sign-in method」タブ →「匿名」(Anonymous)をクリック。
3. 「有効にする」をオンにして「保存」。

### 承認済みドメインを追加する
1. Authentication →「設定」タブ →「承認済みドメイン」。
2. 「ドメインを追加」で、本番サイトのドメイン(例: `xxxx.netlify.app` や独自ドメイン)を追加する。`localhost` は最初から入っている。

---

## 3. Firestore を作る

1. 左メニュー「構築」→「Firestore Database」→「データベースを作成」。
2. ロケーションは **`asia-northeast1`(東京)** を選択 → 「次へ」(あとから変更できません)。
3. セキュリティルールは「**本番環境モード**」を選ぶ → 「作成」。
4. 作成後、上部の「ルール」タブを開き、**リポジトリの `firestore.rules` の中身をすべてコピーして貼り付け** → 「公開」。
   - ここで貼り付ける内容が、他人の手札・山札を読めなくする本体です。必ず行ってください。

---

## 4. Realtime Database を作る

1. 左メニュー「構築」→「Realtime Database」→「データベースを作成」。
2. ロケーションを選ぶ(日本から近いのは `シンガポール(asia-southeast1)`)→「次へ」。
3. セキュリティルールは「**ロックモード**」を選ぶ → 「有効にする」。
4. 画面上部に表示される URL(`https://〜-default-rtdb.asia-southeast1.firebasedatabase.app` のような形)を **メモしておく**(手順 6 で使います)。
5. 「ルール」タブを開き、**リポジトリの `database.rules.json` の中身をすべてコピーして貼り付け** → 「公開」。

---

## 5. ウェブアプリを登録して設定値を取得する

1. プロジェクトのトップ(歯車アイコン)→「プロジェクトの設定」。
2. 「全般」タブの下部「マイアプリ」で、ウェブアイコン `</>` をクリック。
3. アプリのニックネームに `aof-web` などを入力。**「Firebase Hosting も設定する」はチェックしない** → 「アプリを登録」。
4. 表示される `firebaseConfig` の次の値を控える。
   - `apiKey`
   - `authDomain`
   - `projectId`
   - `appId`
   - `storageBucket`(任意)
   - `messagingSenderId`(任意)
5. 「コンソールに進む」で閉じる。

---

## 6. ローカル開発用の環境変数を設定する

1. リポジトリ直下の `.env.example` をコピーして **`.env.local`** という名前で保存する。
2. 手順 4・5 の値を埋める。

```
VITE_FIREBASE_API_KEY=（apiKey）
VITE_FIREBASE_AUTH_DOMAIN=（authDomain）
VITE_FIREBASE_PROJECT_ID=（projectId）
VITE_FIREBASE_APP_ID=（appId）
VITE_FIREBASE_DATABASE_URL=（手順4でメモしたURL）
VITE_FIREBASE_STORAGE_BUCKET=（storageBucket）
VITE_FIREBASE_MESSAGING_SENDER_ID=（messagingSenderId）
```

3. ターミナルで `npm run dev` を実行し、表示された URL(通常 `http://localhost:5173`)を開く。
4. 「収録作品」の **AoF Tournament** を開く。

### 動作確認(1 人でできる方法)
- 通常のウィンドウと **シークレットウィンドウ** を並べて開くと、別ユーザーとして 2 人分を試せます(匿名認証の ID はブラウザごとに別になる)。
- 1 つ目で「CREATE TABLE」を押してテーブルを作成 → 表示された 6 桁のキーを、2 つ目で入力して参加 → 1 つ目(ホスト)で「START」。
- ホスト側のタブは **開いたまま・前面に出したまま** にしてください(裏に回ると進行が止まります)。
- 1 人で試すときは、ホストのロビーの「+ ADD BOT」で Bot を足すと、ウィンドウ 1 つでも対戦できます(Bot の進行もホストの端末が行います)。
- Firebase を使わず見た目や動作だけ確認したい場合は、ホーム画面の下にある **OFFLINE DEMO** から Bot 対戦、ホスト/ゲストのロビー、GAME SET、演出確認を開けます(書き込みは発生しません)。

---

## 7. 本番(Netlify)に環境変数を設定する

1. https://app.netlify.com/ → このサイトを選択 →「Site configuration」→「Environment variables」。
2. 「Add a variable」で、手順 6 と **同じ 5〜7 個の変数をすべて** 追加する(名前は `VITE_FIREBASE_…` のまま)。
3. 「Deploys」→「Trigger deploy」→「Deploy site」で再デプロイする。
   - 環境変数はビルド時に埋め込まれるため、**変数を追加したあとに再ビルド** が必要です。

---

## 8. (任意)ルールを CLI からデプロイしたい場合

コンソールに貼り付ける代わりに、リポジトリの `firebase.json` を使って反映できます。

```
npm install -g firebase-tools
firebase login
firebase use --add          # 手順1のプロジェクトを選ぶ
firebase deploy --only firestore:rules,database
```

---

## 9. (推奨)API キーの利用制限

Firebase のウェブ API キーは公開されても問題ない設計ですが、念のため制限できます。

1. https://console.cloud.google.com/apis/credentials を開き、同じプロジェクトを選択。
2. 「Browser key (auto created by Firebase)」をクリック。
3. 「アプリケーションの制限」→「ウェブサイト」→ 本番ドメインと `localhost:5173` を `https://xxxx.netlify.app/*` の形式で追加 → 保存。

---

## 10. トラブルシューティング

| 症状 | 原因と対処 |
|---|---|
| 画面に「Firebase が未設定です」と出る | `.env.local` が無い、または変数名が違う。保存後に `npm run dev` を再起動する |
| 「サインインに失敗しました」 | 手順 2 の匿名認証が有効になっていない |
| テーブル作成・参加で `permission-denied` | 手順 3・4 のルールが未公開、または貼り付けミス。コンソールの「ルール」を確認 |
| ゲーム開始後に進まない | ホストのタブが裏に回っている/スリープしている。ホストのタブを前面に出す |
| 手番が来ても「ホストを待っています」 | ホストが切断中。ホストが同じブラウザで同じテーブルに入り直すと再開する |
| 本番だけ動かない | Netlify の環境変数の設定漏れ、または追加後に再デプロイしていない(手順 7) |

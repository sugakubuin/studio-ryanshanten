# ビルドを GitHub に移す手順(Netlify は公開のみ)

`main` にプッシュすると、GitHub Actions がテストとビルドを行い、できあがった `dist` を Netlify へアップロードして公開する。Netlify 側ではビルドしない。

```
git push (main)
   └─ GitHub Actions
        ├─ build  : npm ci → テスト(vitest) → npm run build(Firebase の値を埋め込む)
        └─ deploy : dist を Netlify にアップロード(--prod --no-build)
```

この手順は、すでに完了している。設定をやり直すとき、別のサイトで同じことをするとき、トラブルのときに参照する。

関連ファイル:

| ファイル | 役割 |
|---|---|
| `.github/workflows/deploy.yml` | ワークフロー本体 |
| `netlify.toml` | SPA 用の書き換え設定(全パスを `/index.html` へ) |
| `.env.local` | Firebase の設定値(手元用。git には含めない) |

---

## 0. 用意するもの

| 項目 | 内容 |
|---|---|
| GitHub | リポジトリの Settings を開ける権限 |
| Netlify | プロジェクトの設定を変えられるアカウント |
| 値 | `.env.local` の `VITE_FIREBASE_*` 7 個 |

## 1. Netlify の自動ビルドを止める

止めないと、プッシュのたびに Netlify 側でもビルドが走り、GitHub Actions の公開と二重になる。

1. Netlify にログインし、左メニューの **Projects** から対象プロジェクト(`studio-ryanshanten`)を開く。
2. 画面上部の **Project configuration**(旧称 Site configuration)を開く。
3. 上部のタブから **Developer settings** を選ぶ。
4. 左の一覧から **Build settings** を選ぶ。
   - 一覧には Repository / Deploy status badge / Build settings / Build hooks などが並んでいる。
5. 画面を下へスクロールし、**Build status** を探す。
6. **Stopped builds** を選ぶ(ラジオボタン)。
   - 選ぶと、黄色い警告「Your project won't be updated by Netlify until you activate builds.」が出る。これは想定どおり。
7. 下の **Save**(水色のボタン)を押す。
8. 保存できたか確認するため、ページを開き直し、**Stopped builds** のままか見る。

注意:

- **Configuration** タブ(Danger zone だけのページ)は、この作業には使わない。そこにある **Disable project** は、サイトが見られなくなるので、押さない。
- GitHub とのリポジトリ連携(Repository)は、切らなくてよい。

## 2. Netlify の Site ID を控える

1. 同じ Project configuration で、**General** タブを開く。
2. 左の **Project details** を選ぶ。
3. **Project ID**(下に「Also known as Site ID」とある)の値を控える。右のコピーボタンで取れる。
   - 形式は `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`。
   - この値は後で GitHub の `NETLIFY_SITE_ID` に入れる。

## 3. Netlify の Personal access token を作る

GitHub Actions が、あなたに代わって Netlify に公開するための鍵になる。

1. Netlify の画面左下のアカウント(アイコンと名前)を押し、**User settings** を開く。
2. 左のメニューの **Applications** の下にある **OAuth** を選ぶ。
   - Applications の下には OAuth と Connectors がある。**Connectors** ではない。
3. ページ内の **Personal access tokens** の欄で、新しいトークンを作る(New access token)。
   - 名前(説明)は `github-actions-deploy` のように、用途が分かるものにする。
   - 有効期限が選べるときは、長めか無期限にする。短いと、切れたときに公開が失敗する。
4. 作成すると、トークンの値が **1 度だけ** 表示される。画面を閉じる前にコピーする。
   - 値は、チャットやコードのファイルには貼らない。次の手順で、GitHub の Secrets にだけ入れる。

以前に作ったトークンも使えるが、期限切れや、値の控え忘れで失敗しやすい。専用に新しく作るのを勧める。専用にしておくと、漏れたときに、これだけを削除できる。

## 4. GitHub の Secrets を登録する

1. GitHub で対象のリポジトリ(`sugakubuin/studio-ryanshanten`)を開く。
2. 上部の **Settings** を押す。
3. 左のメニューの **Secrets and variables** を開き、**Actions** を選ぶ。
4. **Repository secrets** の欄の、緑の **New repository secret** を押す。
5. **Name** に名前、**Secret** に値を入れ、**Add secret** を押す。
6. 次の 9 個を、1 個ずつ登録する(5 を 9 回くり返す)。

| Name | 値 |
|---|---|
| `NETLIFY_AUTH_TOKEN` | 手順 3 で作ったトークン |
| `NETLIFY_SITE_ID` | 手順 2 の Project ID |
| `VITE_FIREBASE_API_KEY` | `.env.local` の同じ名前の行の `=` の右 |
| `VITE_FIREBASE_AUTH_DOMAIN` | 同上 |
| `VITE_FIREBASE_PROJECT_ID` | 同上 |
| `VITE_FIREBASE_APP_ID` | 同上 |
| `VITE_FIREBASE_DATABASE_URL` | 同上 |
| `VITE_FIREBASE_STORAGE_BUCKET` | 同上 |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | 同上 |

入力のコツ:

- **Name は 1 文字も違えない。** 上の表をコピーする。違うと、ビルドが Firebase につながらない。
- **値は `=` の右側だけ。** `VITE_FIREBASE_…=` の部分は含めない。
- 値の前後に、引用符(`"` `'`)や空白、改行を入れない。
- 登録後は、値を画面で見られない。間違えたら、一覧の鉛筆アイコンから、同じ名前で入れ直す。
- 完了すると、一覧に 9 個が並ぶ(Last updated が登録した時刻になる)。

`VITE_FIREBASE_*` はブラウザに配られる前提の値なので、公開されても致命的ではない(守っているのは Firestore / Realtime Database のルール)。それでも Secrets に入れるのは、ビルドのログで値を伏せるため。

## 5. ワークフローを追加する

リポジトリに `.github/workflows/deploy.yml` を置く(すでにある)。動作は次のとおり。

| きっかけ | 動き |
|---|---|
| `main` へのプッシュ | テスト → ビルド → Netlify に公開 |
| プルリクエスト | テスト → ビルドのみ(公開しない) |

- テストかビルドが失敗したら、公開されない。
- ビルドのとき、Secrets の `VITE_FIREBASE_*` を環境変数として渡す。
- 公開は、`netlify deploy --prod --no-build --dir=dist` で行う。リポジトリも取得するのは、`netlify.toml` の書き換え設定を読ませるため。

## 6. 動作を確認する

1. ワークフローをコミットして `main` にプッシュする。
2. GitHub のリポジトリの上部の **Actions** タブを開く。
3. 一番上の実行(`Build and deploy`)を開く。**build** と **deploy** の 2 つのジョブが、緑のチェックになれば成功。
4. Netlify の対象プロジェクトの **Deploys** で、最新の公開が「GitHub Actions …」のメッセージで出ているか見る。
5. 本番のサイトを開き、更新が反映されているか確認する(反映されないときは、強制再読み込み Ctrl+Shift+R)。

以降は、`main` にプッシュするだけで、同じ流れで公開される。

## 7. うまくいかないとき

| 症状 | 原因と対処 |
|---|---|
| deploy で `Unauthorized: could not retrieve project` | `NETLIFY_AUTH_TOKEN` が無効、または `NETLIFY_SITE_ID` の貼り間違い。トークンを作り直して Secret を更新し、Site ID も前後に空白がないよう入れ直す。更新後、失敗した実行を開き、右上の **Re-run failed jobs** を押す(コミットは不要)。 |
| build で失敗 | ログを開いて、テストか型チェックのエラーを見る。手元で `npx vitest run` と `npm run build` を実行して、同じエラーが出るか確認する。 |
| 公開後に、サイトで Firebase につながらない | `VITE_FIREBASE_*` の名前の間違い、または値の貼り間違い。Secret を更新して、実行をやり直す。名前は、`deploy.yml` の `env:` と一致させる。 |
| Netlify でもビルドが走っている | 手順 1 の **Stopped builds** が保存されていない。もう一度、設定を開いて確認する。 |
| 公開されたが、古いまま | ブラウザのキャッシュ。Ctrl+Shift+R で再読み込みする。 |
| 前の公開に戻したい | Netlify の **Deploys** で、戻したい公開を開き、**Publish deploy** を押す。 |

## 8. 注意事項

- Netlify の環境変数(Environment variables)を変えても、サイトには反映されない。値は、GitHub の Secrets が正になる。
- トークンに期限がある場合は、切れる前に作り直して、`NETLIFY_AUTH_TOKEN` を更新する。
- Netlify のビルドを再び使いたいときは、手順 1 の **Build status** を **Active builds** に戻す。このとき、GitHub Actions の公開は、止めるか、同じ内容の二重公開になることを理解しておく。

# こだま町　Cloudflare 運用版

最初に「運用と引き継ぎ.md」を参照してください。管理室、通報、閲覧専用の巡回スクリプト、問いの予約を追加しました。

未公開。静的ファイルだけを公開すると投稿できません。Workers が判定と保存を受け持ちます。D1 は検査済み投稿、匿名の投票、件数制限用の記録を持ちます。

## 検証環境の再確認

2026年12月18日に検証用のD1とTurnstileを作成済み。どちらも名前は `kodama-town-staging`。同じものを作り直さない。運用版のフォルダで以下を実行する。Node.js 22.14以上を使用。このMacの実測は24.4.1。

### 外部通信をしない試験

```sh
node test.mjs
node daily-test.mjs
node examples-test.mjs
node staging-check.mjs
NODE_PATH="$HOME/Documents/remotion/node_modules" node turnstile-test.cjs
```

最後の試験はこのMacにあるPlaywrightとChromeを使う。Playwrightを導入済みの他の環境ではNODE_PATHを省ける。失敗、時間切れ、期限切れ、描画失敗、回答の編集、昨日の町への往復、問いの変更、午前0時の切り替え、成功通知の重複を確認する。入力は架空。町への送信先は試験内で模擬する。

### 実投稿の通し試験（外部通信なし）

画面から投稿し、worker.mjs（`wrangler dev --local`）とローカルD1を通って、町に表示されるまでを確かめる。Turnstileの判定とJevだけを模擬する（e2e/worker.mjs）。実キーは使わず、デプロイもしない。1分あたりの件数制限を測るので、実行に1〜2分かかる。

```sh
WRANGLER_BIN=<wranglerのパス> NODE_PATH="$HOME/Documents/remotion/node_modules" node e2e-test.cjs
```

### Cloudflareに接続する試験

このMacの同期対象外にある `~/.config/kodama-town-staging/` に、D1の識別子を記録した `d1-id` と、Turnstile用の `turnstile.json` がある。フォルダは本人だけがアクセスでき、ファイルは本人だけが読み書きできる状態を保つ。鍵の値は表示しない。設定を別のPCにコピーしない。

- `node staging-check.mjs --cloud` はWranglerで検証用ホスト、サイトキー、D1の接続先と表定義を照合する。町と管理室の読み取り処理を件数の集計に限定し、投稿を作成しない。このMacでWranglerがパスにない場合は、導入済みの実行ファイルのパスを `WRANGLER_BIN` に渡す。
- `NODE_PATH="$HOME/Documents/remotion/node_modules" node turnstile-test.cjs --cloudflare-test` は[公式テストキー](https://developers.cloudflare.com/turnstile/troubleshooting/testing/)で成功と失敗を試す。確認用トークンだけを照合し、投稿先は模擬する。公式テストキーの応答は実ホストの判定には使わない。
- `node turnstile-local.mjs` は検証用の実鍵で本人が確認する場合だけ使う。表示されたlocalhostのURLを開く。回答欄はない。成功、ホスト名、用途がすべて一致した場合に完了とし、受付を終了する。未完了でも10分で受付を終了する。既に成功しているので、設定変更などがなければ再実行は不要。

## 将来、別環境を準備する場合

検証用と公開用を分ける。マイドライブ内の `wrangler.jsonc` と `public/index.html` は置換前の原本。公開設定や定期処理を含む原本をそのままデプロイしない。以下は別環境を用意する際の手順で、公開や課金の許可を示すものではない。

1. Node.js 22.14 以上で node test.mjs を実行します。外部APIは模擬、DBはメモリー上のSQLiteです。
2. 対象環境のD1を確認し、作業用コピーのwrangler.jsoncのdatabase_nameとdatabase_idを対応させます。新規DBに限りschema.sqlを適用します。ローカルの原本設定では npx wrangler d1 execute kodama-town --local --file=./schema.sql を使います。
3. Turnstile の検証用ウィジェットに使うホストを登録し、public/index.html 内の REPLACE_WITH_TURNSTILE_SITE_KEY を公開サイトキーに置き換えます。秘密鍵は書き込みません。
4. Workers の秘密情報に TURNSTILE_SECRET、TYPESAFE_API_KEY、IP_SALT を設定します。IP_SALT は十分に長い乱数です。管理室・巡回・予約の鍵は別々にします。ローカルは同期対象外で管理し、マイドライブに .dev.vars を置きません。HTMLやwrangler.jsoncには秘密情報を入れません。
5. npx wrangler dev で検証します。実キーを使うと投稿時に外部通信と費用が発生し得ます。日次上限 DAILY_LIMIT は初期値100リクエストで、料金の上限ではありません。日付と集計は日本時間です。

## 公開前の確認

- TypeSafe AI の Jev に問いと投稿を送り、5項目の Noul がすべて0.75以上のときだけ保存。しきい値は仮です。短い答え、方言、伏せ字、個人情報、意味のない羅列を含む日本語のテスト例で実測し、過剰拒否と見逃しを確認してください。通信エラー時も非表示です。連絡先など一部は手前で拒否しますが、検出しきれない内容も外部に送られ得ます。
- 独立したブラウザで投稿、いいね、期限切れを確認。最新60件を取得し、新着と人気を優先します。通常3時間、1票30分延長、最長6時間。日付が変わると昨日の町に移り、期限を過ぎたら配信対象から外れます。期限切れのDB行は投稿時と15分ごとの処理で消去します。
- 本人確認はありません。票はブラウザ識別子ごとに1件で、複数端末や再生成による水増しを完全には防げません。作例には仮の票があります。
- 公開前に異議対応、利用規約・外部送信の説明、アクセス制限と費用監視を整備し、実環境で障害時と負荷を検証してください。


## 12月18日の投稿判定試験

未公開版では、事前に決めた4案から一律0.75を試験採用した。Jev 1.14.0に架空の19件を各1回送信した。通常回答9件の誤拒否は旧基準9件、A・B各3件、一律0.75で0件。拒否対象10件の見逃しは全案0件。端末で止めた7件は含めていない。応答ファイルのpassは変更前の判定。モデル更新や実投稿で同じ結果を保証しない。公開前に問いに沿った広告、遠回しな攻撃、個人情報の見逃しを追加点検する。

再試験は外部送信なしで node moderation-compare.mjs .audit/20261218_Jev追加19件.json と node moderation-replay.mjs を実行する。


## 本番公開（12/19 Kiyoshiの指示で準備）

wrangler にログイン済みの端末で、このフォルダから実行する。何度実行してもよい。

```sh
node deploy.mjs --dry-run   # 何をするかだけ表示
node deploy.mjs             # D1作成（初回）→ 表の作成（初回）→ 鍵の生成（初回）→ 公開 → 秘密情報の登録
```

- 鍵と識別子は `~/.config/kodama-town-prod/`（本人だけが読める）に置き、画面にもリポジトリにも出さない。管理室の鍵は同フォルダの `ADMIN_KEY`。
- 投稿を受け付けるには、同フォルダに `turnstile.json`（本番用ウィジェット。ホスト名は公開URL）と `typesafe-key`（JevのAPIキー）を置いて再実行する。ないあいだは町の表示だけで、投稿は403。
- 検証用の `kodama-town-staging` とは別のD1を使う。
- 試験: `node deploy-test.mjs`（偽のwranglerで通す。外部通信なし）。
- 不適切な投稿の見回りは `MODERATION.md`（Claude の定期実行。見回り専用の鍵 MODERATOR_KEY）。

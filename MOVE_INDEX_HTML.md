# public/index.html を入れる手順（Mac）

index.html は約7.7MBあり、Driveコネクタ経由では移せなかったため、このリポジトリには未登録。

1. 運用版の `public/index.html` をこのリポジトリの `public/` にコピーする。
2. 公開前確認: `grep -nE "secret|SECRET|sk-" public/index.html` で秘密鍵が埋まっていないこと。`REPLACE_WITH_TURNSTILE_SITE_KEY` が置換欄のまま残っていること。
3. `git add public/index.html && git commit && git push`
4. 街灯の修正（20261219_街灯を戻す差分.md）は、この index.html に対して適用する。

済んだらこのファイルは削除してよい。

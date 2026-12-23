# こだま町

- 正は このGitHubリポジトリ。12/19にKiyoshiの指示でCloudflareでの一般公開を進めている（手順は README「本番公開」、見回りは MODERATION.md）。有料契約は保留。鍵や秘密情報はコミットしない。
- 進め方は poteto mode（`.claude/skills/pstack/references/poteto-mode.md`）。作る・直す依頼では最初にこれを読む。
- 現状と次の作業は `運用と引き継ぎ.md`（街灯修正はPR #1でmainに取り込み済み）。
- 試験: `node test.mjs`、`node daily-test.mjs`、`node examples-test.mjs`、`node contact-test.mjs`、`node moderation-replay.mjs`（.audit が要る）、`node moderate-test.mjs`、`node deploy-test.mjs`、通し試験は `e2e-test.cjs`（README参照）。画面の試験（light-test.cjs、view-test.cjs）は見本画像を上書きするのでコピーで実行。

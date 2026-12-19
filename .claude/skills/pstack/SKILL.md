---
name: pstack
description: 業務の思考整理・相談・依頼の深掘り（sharpen）、成果物作成・自動化・修正（poteto-mode）、資料・計画・要件の穴探しと批判的検査（interrogate）、変更の影響範囲検証（blast-radius）、全体構成・業務フロー設計（architect）、手順書・教材・説明文の構造化（technical-writing）、意図の言い直し（in-your-own-words）、文章の推敲・AIっぽさ除去（unslop）、専門用語なしの短い言い直し（bro）、平易な段階解説（teach）、仕組みと流れの説明（how）、記録に基づく理由・経緯の説明（why）、判断と根拠のTSV/表記録（show-me-your-work）、振り返りと再発防止（reflect）を統合した実務スキル。「〜したい」「作り直したい」「相談したい」「作って」「自動化して」「確認して」「穴はない？」「影響範囲」「ここを変えたら何が壊れる」「設計して」「構成を考えて」「手順書を書いて」「教材の構成」「AIっぽさを消して」「簡単に言うと？」「解説して」「どう動いている？」「なぜこうなっている？」「根拠を表にして」「振り返り」「/pstack」などの依頼で最優先で使用する。
---

# Pstack（統合実務スキルパック：全14モード）

ユーザーの依頼に合うモードを下の表から選び、**必ず `references/<モード名>.md` をファイル読み取り機能で開いて**（このスキルのフォルダパスを付けて開くこと）、その手順どおりに実行する。

- 雑談、一般的な知識だけで答えられる単純な質問、1か所の誤字修正、「OK」「ありがとう」の相槌では使わない。
- 実行した回答の最後に、必ず `使ったスキル：pstack（モード名）` と1行書く（例：`使ったスキル：pstack（sharpen）`）。複数モードを連続使用した場合は `pstack（in-your-own-words → sharpen）` のように書く。

---

## 場面 → 読むファイル（`references/`）

| ユーザーの依頼・場面（よくある言い方） | モード名 | 読むファイル |
|---|---|---|
| やり方や終わりの形が曖昧（「〜したい」「作り直したい」「いい感じに」「相談したい」「何がいいかな」「どう進めるか」） | `sharpen` | `references/sharpen.md` |
| 作る・動かす・自動化する・複数ステップの成果物（Excel・スクリプト・資料・手順書）を仕上げる・不具合を直す | `poteto-mode` | `references/poteto-mode.md` |
| 全体構成・業務フロー・教育体系・ツール連携を設計したい（「設計して」「構成を比べて」「どう組み立てる？」） | `architect` | `references/architect.md` |
| 変更の影響範囲を調べたい（「ここを変えたら何が壊れる？」「影響範囲は？」「波及先をチェックして」） | `blast-radius` | `references/blast-radius.md` |
| 話が噛み合っていない、「そういうことじゃない」、意図を確かめたい、大きな作業の着手前 | `in-your-own-words` | `references/in-your-own-words.md` |
| 「確認して」「チェックして」「検査して」「穴はない？」「厳しくレビューして」（資料・要件・計画・コード） | `interrogate` | `references/interrogate.md` |
| 手順書・マニュアル・教材・役員説明資料を、読み手が迷わない構造で書きたい／直したい | `technical-writing` | `references/technical-writing.md` |
| 文章の推敲・修正、AIっぽさを消したい（メール・報告書・説明文・スライド原稿） | `unslop` | `references/unslop.md` |
| 「わからない」「つまり？」「難しい」「簡単に言うと？」「長い」「解説長い」 | `bro` | `references/bro.md` |
| 「解説して」「これで何ができる？」「ちゃんと理解したい」（記事・URL・製品・仕組みを初めて知りたい） | `teach` | `references/teach.md` |
| 「どう動いている？」「仕組み・流れ・役割分担は？」 | `how` | `references/how.md` |
| 「なぜこうなっている？」「理由・経緯・根拠は？」 | `why` | `references/why.md` |
| 判断と根拠を1行ずつ表（TSV）で残したい、重要な調査・検査の証跡を残したい | `show-me-your-work` | `references/show-me-your-work.md` |
| 振り返り、作業の終わり、同じ失敗を繰り返さないように改善したい | `reflect` | `references/reflect.md` |

---

## 続けて使う順（馴染みのない分野・大きめの依頼）
1. `references/in-your-own-words.md`（2〜3行で目的と問題を言い直して方向をそろえる）
2. `references/sharpen.md`（一流のプロ視点・一次情報・手法・合格基準を出して依頼を磨く）
3. 設計が必要なら `references/architect.md`（異なる2案を比較設計）、作成なら `references/poteto-mode.md`（最小解から作り実物で検証）
4. 重要な成果物や変更の確定前は `references/interrogate.md`（穴探し）や `references/blast-radius.md`（影響範囲確認）で検査する

※ すでに方向が合っていて続きをやるだけのときは、該当モード1つだけを実行してよい。

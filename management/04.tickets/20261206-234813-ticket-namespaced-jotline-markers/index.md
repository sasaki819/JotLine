---
id: 20261206-234813-ticket-namespaced-jotline-markers
title: カードとグループの HTML コメントを jotline 名前空間に統一する
status: done
created: 2026-12-06 23:48:13
updated: 2026-12-07 18:07:16
phase: closing
phase_status: done
branch: feature/20261206-234813-ticket-namespaced-jotline-markers
parent: null
children: []
discussions: []
adrs: []
---

# カードとグループの HTML コメントを jotline 名前空間に統一する

## 概要

自分で書いた HTML コメントや他のプラグインの目印との衝突を防ぐため、カードとグループの境界を表すコメントに `jotline:` を付ける。
Vault タスク 0005 の新書式案を採用し、今回の依頼に従って旧書式の互換読み込みと自動変換は実装対象から外す。

| 用途 | 単独行に記述するマーカー |
| :--- | :--- |
| カードの開始 | `<!-- jotline:card -->` |
| 未分類グループの開始 | `<!-- jotline:group -->` |
| 名前付きグループの開始 | `<!-- jotline:group name=idea -->` |
| 空白を含む名前のグループの開始 | `<!-- jotline:group name="設計 メモ" -->` |

## AC（受け入れ条件）

* [x] 上表のマーカーを単独行に書いたノートを開くと、指定した順序・所属・本文でカードが表示される。本文の途中に書いたマーカー例や、他の名前空間のコメントは本文として保持する。
* [x] カードの追加、グループの作成・改名後に保存すると、境界には新書式だけが出力される。保存したノートを再び開いても、日本語や空白を含むグループ名、カードの順序・所属・本文が保たれる。
* [x] スクラッチパッドの初期作成と、JotLine から新規 Markdown ファイルを作成する操作の両方で、初期内容に `<!-- jotline:group -->` が使われる。
* [x] `<!-- card -->`、`<!-- group -->`、`<!-- group: idea -->` は通常の本文として保持する。旧書式だけで区切ったノートは未分類の1枚として開き、新旧が混在するノートは新書式の行でのみ区切られる。
* [x] データ形式仕様書、README、配布用・自動生成用の `_jotline.readme.md` の説明と例を揃える。利用者が更新前に判断できるよう、旧ノートの区切りを引き継ぐにはマーカーの書き換えが必要であることを明記する。

## DoR（着手合意）

* **任せる範囲**：JotLine リポジトリ内の読み書き、ファイル初期化、テスト、利用者向け文書を更新する。実際の Vault 内のノートや運用ルールの書き換え、端末への配布は Vault タスク 0005 側で扱う。
* **グループ名の表記**：空白を含む名前は二重引用符で囲む。引用符やバックスラッシュの扱いと検証例は[作業計画](plan.md)で合意した。
* **着手合意**：利用者は上記の範囲と引用符を使う書式を承認した。

## 現在地

受け入れ条件5件を満たし、利用者の承認により作業ブランチでチケットをクローズした。README の移行手順に関する指摘2件は[独立再確認](review/index.md)で解消した。

## 変更ファイル

<!-- AICO:AUTO:BEGIN:changed-files -->

| 種別 | パス |
| :--- | :--- |
| `M` | `AGENTS.md` |
| `M` | `CHANGELOG.md` |
| `M` | `README.md` |
| `M` | `_jotline.readme.md` |
| `M` | `docs/architecture/01.Architecture.md` |
| `M` | `docs/architecture/02.Data-Format-Spec.md` |
| `M` | `docs/architecture/03.UI-UX-Specification.md` |
| `M` | `docs/architecture/04.Non-Functional.md` |
| `M` | `manifest.json` |
| `M` | `package-lock.json` |
| `M` | `package.json` |
| `M` | `scripts/card-context-menu.test.mjs` |
| `M` | `scripts/drop-preview.test.mjs` |
| `M` | `scripts/empty-unclassified-group.test.mjs` |
| `M` | `scripts/group-dissolve.test.mjs` |
| `M` | `scripts/group-rename.test.mjs` |
| `M` | `scripts/inline-card-add.test.mjs` |
| `A` | `scripts/scratchpad.test.mjs` |
| `M` | `scripts/unclassified-spacing.test.mjs` |
| `M` | `src/main.ts` |
| `M` | `src/parser.test.ts` |
| `M` | `src/parser.ts` |
| `M` | `src/store.test.ts` |
| `M` | `src/templates/readmeTemplate.ts` |
| `M` | `src/types.ts` |

<!-- AICO:AUTO:END:changed-files -->

## DoD（完了の定義）

| AC | 検証結果と根拠 |
| :--- | :--- |
| 1. 読み込み | [パーサーテスト](../../../src/parser.test.ts)で単独行、本文内の例、別名前空間、不正な宣言を検証した。仕様書の Markdown 例を実装で読み取った結果も、JSON 例の4グループ・5枚と一致した。 |
| 2. 保存と再読込 | [ストアテスト](../../../src/store.test.ts)でカード追加・グループ作成と改名・再読込・Undo／Redo を検証した。グループ名の引用符、バックスラッシュ、山括弧、制御文字の往復はパーサーテストで確認した。 |
| 3. 初期作成 | [スクラッチパッドのテスト](../../../scripts/scratchpad.test.mjs)で、起動時と作成失敗後の再試行が同じ未分類宣言行と末尾改行を書き、既存ファイルを保持することを確認した。 |
| 4. 旧形式の扱い | 旧形式だけのノートは未分類の1枚となり、混在時は新書式だけが境界になる。保存・再読込・コピー後も旧コメントが本文に残り、Undo で元のファイル内容まで戻ることを確認した。 |
| 5. 利用案内 | [README](../../../README.md)と[配布ガイド](../../../_jotline.readme.md)に更新前の書き換え例を掲載した。生成ガイドとの全文一致と、両文書のサンプルがそれぞれ2グループ・4枚として読み込めることを確認した。 |

* **検証環境**：Ubuntu 26.04.1、Node.js v24.13.1。Vitest 17ファイル・214件、型チェック、本番ビルド、AIco 診断、差分チェックが通過した。
* **未検証項目**：UI は jsdom、Vault はテスト用の代替実装で検証した。Obsidian デスクトップ・モバイル実機での操作確認は未実施。
* **設計書の更新**：[データ形式仕様書](../../../docs/architecture/02.Data-Format-Spec.md)に読み書き規則と旧ノートの扱いを記載し、関連する設計書のマーカー例を揃えた。
* **ADR の要否判断**：追加の ADR は不要と判断した。今回の保存形式と旧形式の取り扱いはデータ形式仕様書で定義し、履歴には既存の[テキストスナップショット方式](../../03.adr/20261020-003000-adr-undo-history-as-text-snapshots.md)を使う。
* **完了承認**：利用者は、自動検証と[独立再確認の結果](review/index.md)を確認し、Obsidian 実機での操作確認を未実施としてチケットの完了を承認した。

## 親子チケット・関連

* 背景は Vault タスク 0005「JotLine の目印を jotline 名前空間に移す」と、SourceInclude の「目印の書式」に記録されている。
* [データ形式仕様書](../../../docs/architecture/02.Data-Format-Spec.md)と[パーサー](../../../src/parser.ts)で現行の境界判定と保存形式を確認できる。

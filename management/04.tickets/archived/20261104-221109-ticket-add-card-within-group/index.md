---
id: 20261104-221109-ticket-add-card-within-group
title: グループ内の任意の位置にカードを直接追加する
status: done
created: 2026-11-04 22:11:09
updated: 2026-11-29 21:52:00
phase: closing
phase_status: done
branch: feature/20261104-221109-ticket-add-card-within-group
parent: null
children: []
discussions: []
adrs: []
---
# グループ内の任意の位置にカードを直接追加する

## 概要

旧管理番号: Item 0009

グループへカードを直接追加できるようにする。任意の既存カードの直後にも新しいカードを追加できるようにする。あわせて既存の返信機能（未分類カードへのカード追加とスレッド化を同時に行う機能を含む）を廃止し、「下にカードを追加」へ一本化する。

## AC（受け入れ条件）

* [x] 利用者が追加先のグループを指定してカードを作成できる。
* [x] 利用者が任意のカードの直後を指定して新しいカードを作成でき、追加されたカードは指定したカードと同じ所属先の直後に配置される。
* [x] 作成したカードの所属グループと並び順が保存され、再読み込み後も維持される。

## DoR（着手合意）

* **任せる範囲**：ユーザー確定仕様（1-A インライン入力欄、2-A グループヘッダー＋ボタン＆カードアクションバー／右クリックメニュー「下にカードを追加」、3 返信機能廃止・一本化）に基づき、計画・設計書更新・実装・テスト・独立レビュー／再確認・クローズ・MR作成・CI通過後スカッシュマージまで一括委任
* **未決事項**：なし
* **着手合意**：合意済み（2026-11-29、ユーザーが UI/UX 方針 1-A・2-A・返信機能廃止を明示決定）

## 現在地

* **状況**：実装・自動テスト（15 ファイル 174 件）・型チェック・ビルド・独立レビュー（Round 1：5 件検出）および全件修正後の独立再確認（解消 5 件 / 新規指摘 0 件）を完了し、クローズ条件を満たした
* **ブロッカー（確認待ち）**：なし
* **次に取る行動**：コミット・プッシュのうえ Merge Request を作成し、CI パイプライン通過後にスカッシュマージおよび統合ブランチ一覧再生成を行う

## 変更ファイル

<!-- AICO:AUTO:BEGIN:changed-files -->

| 種別 | パス |
| :--- | :--- |
| `M` | `README.md` |
| `M` | `_jotline.readme.md` |
| `M` | `docs/architecture/00.Overview.md` |
| `M` | `docs/architecture/01.Architecture.md` |
| `M` | `docs/architecture/03.UI-UX-Specification.md` |
| `A` | `scripts/inline-card-add.test.mjs` |
| `M` | `src/i18n/locales/en.ts` |
| `M` | `src/i18n/locales/ja.ts` |
| `M` | `src/parser.test.ts` |
| `M` | `src/parser.ts` |
| `M` | `src/store.test.ts` |
| `M` | `src/store.ts` |
| `M` | `src/templates/readmeTemplate.ts` |
| `M` | `src/types.ts` |
| `M` | `src/ui/App.svelte` |
| `M` | `src/ui/CardView.svelte` |
| `M` | `src/ui/GroupView.svelte` |
| `A` | `src/ui/InlineCardComposer.svelte` |

<!-- AICO:AUTO:END:changed-files -->

## DoD（完了の定義）

* **AC 検証結果と根拠**：AC 1〜3 すべて達成。`npm test`（15 ファイル 174 件：`src/parser.test.ts` 39 件、`src/store.test.ts` 54 件、`scripts/inline-card-add.test.mjs` 8 件等）、`npx tsc --noEmit`、`npm run build`、`./tools/aico.sh doctor --strict`（`OK=9, WARN=0, ERROR=0`）および独立レビュー／再確認（`review/index.md`）をすべて通過。
* **未検証項目と人の判断結果**：Obsidian 実機確認は未実施（自動テスト通過＋事前合意により完了）
* **プロジェクト側設計書・仕様書の更新確認**：`docs/architecture/00.Overview.md`・`docs/architecture/01.Architecture.md`・`docs/architecture/03.UI-UX-Specification.md`・`README.md`・`_jotline.readme.md`・`src/templates/readmeTemplate.ts` を新仕様（グループ／カード直下インライン追加および返信機能廃止）に同期済み
* **ADR の要否判断**：不要（既存の HTML コメントデータ形式・`JotStore` 設計の範囲内での UI/UX 変更および廃止であり、複数領域へ波及するアーキテクチャ方針転換ではないため）
* **関連記録への導線確認**：`plan.md`・`review/index.md`・`review/findings/implementation-round1-001..005.md` の相互参照およびリンク整合を `doctor --strict` で確認済み

## 親子チケット・関連

* 旧管理番号: Item 0009（元ファイル: `backlog/items/0009-add-card-within-group.md`）

---
id: 20261227-010726-ticket-sync-scratchpad-guide
title: スクラッチパッドと同じフォルダーの書式ガイドを同梱版に自動更新する
status: done
created: 2026-12-27 01:07:26
updated: 2026-12-28 10:13:50
phase: closing
phase_status: done
branch: feature/20261227-010726-ticket-sync-scratchpad-guide
parent: null
children: []
discussions:
  - 20261226-101606-discussion-keep-vault-guide-current
adrs: []
---

# スクラッチパッドと同じフォルダーの書式ガイドを同梱版に自動更新する

## 概要

以前の版の書式ガイドを参照すると、利用者や AI が旧マーカーで追記したメモが直前のカードに入ることがある。
スクラッチパッドと同じフォルダーに `_jotline.readme.md` を配置し、使用中のプラグインに同梱されたガイドと内容を揃える。

## AC（受け入れ条件）

* [x] スクラッチパッドの自動作成が有効な場合、プラグイン起動時とスクラッチパッドを開くときの両方で、設定中のスクラッチパッドと同じフォルダーにあるガイドを確認する。既定の保存先なら `_jotline.readme.md`、`notes/capture.md` なら `notes/_jotline.readme.md` が対象になる。
* [x] 対象のガイドが存在しない場合、同梱版と同じ本文で新規作成する。
* [x] ガイドの内容が同梱版と異なる場合、旧版の説明や利用者の追記を含む全文を同梱版で上書きする。
* [x] 同梱版と内容が一致する場合、繰り返し開いてもガイドへの書き込みが発生しない。
* [x] 自動作成が無効な場合、起動時にもスクラッチパッドを開くときにもガイドの作成・上書きを行わない。
* [x] ガイドの更新で既存のスクラッチパッドの本文を変更しない。両者が同じファイルを指す場合もメモを保護する。
* [x] スクラッチパッドの保存先を別のフォルダーに変更した場合、以前のフォルダーのガイドをそのまま残し、現在のフォルダーのガイドだけを更新対象とする。
* [x] 利用者がプラグインを更新する前に、README とリリースノートの両方で、対象のパス、上書きのタイミング、独自の追記が消えることとその退避方法を確認できる。

## DoR（着手合意）

* **任せる範囲**：ガイドの保存先の決定と作成・更新処理、回帰テスト、関連する設計書と利用者向けの案内を更新する。
* **未決事項**：なし
* **着手合意**：2026-12-27 に、旧フォルダーのガイドを残し、README とリリースノートで上書きと退避方法を事前に案内する方針で合意した。

## 現在地

* **状況**：受け入れ条件8件を検証し、[レビュー指摘](review/index.md)全5件の解消を確認した。2026-12-28 に完了承認を受け、作業ブランチでクローズした。
* **ブロッカー（確認待ち）**：なし
* **次に取る行動**：`main` へのマージ後に統合ブランチで管理一覧を再生成する。

## 変更ファイル

<!-- AICO:AUTO:BEGIN:changed-files -->

| 種別 | パス |
| :--- | :--- |
| `M` | `CHANGELOG.md` |
| `M` | `README.md` |
| `M` | `docs/architecture/01.Architecture.md` |
| `M` | `docs/architecture/04.Non-Functional.md` |
| `M` | `scripts/scratchpad.test.mjs` |
| `M` | `src/main.ts` |
| `M` | `src/templates/readmeTemplate.ts` |

<!-- AICO:AUTO:END:changed-files -->

## DoD（完了の定義）

### AC 検証結果と根拠

| 対象 | 結果と根拠 |
| :--- | :--- |
| 1・2 配置と新規作成 | [回帰テスト](../../../scripts/scratchpad.test.mjs)で通常の新規作成と[変更先の同期](review/findings/implementation-round1-001-sync-current-scratchpad-on-open.md)を確認した。[起動時の同期中にガイドを移動した場合](review/findings/implementation-round4-001-recheck-moved-guide-for-waiting-note.md)も移動先を保護し、初回表示までに配置先へ同梱版を作成した。 |
| 3 差分時の更新 | 旧版や追記のあるガイドの全文置換と、[先行処理が一時的に失敗した場合の同期](review/findings/implementation-round3-001-retry-failed-shared-guide-sync.md)を確認した。 |
| 4 書き込みの省略 | 同一内容の再オープンで書き込まず、[別フォルダーを経由して戻る場合](review/findings/implementation-round1-002-deduplicate-pending-guide-sync.md)と[同じフォルダーの別メモに切り替える場合](review/findings/implementation-round2-001-deduplicate-shared-folder-guide.md)に書き込みが1回に収まることを確認した。 |
| 5〜7 メモと旧ガイドの保護 | 自動作成の無効化、メモの保護、保存先の切り替え後に旧ガイドがそのまま残ることを確認した。 |
| 8 事前案内 | [README](../../../README.md#before-updating-jotline)と[次版の原稿](../../../CHANGELOG.md#unreleased)で対象パス・更新時期・追記の消失・退避手順を照合した。仮の版見出しでリリース本文を抽出し、2.0.0 の本文も変更前と一致した。 |

### 検証環境と残る確認

* **自動検証**：Linux x86_64、Node.js 24.13.1、npm 11.8.0、Vitest 2.1.9 でスクラッチパッド関連46件を含む全17ファイル・257件が成功した。
* **独立再確認**：[全4ラウンドの指摘5件](review/index.md)が解消し、最終の再確認で差し戻し・新規指摘はなかった。[ガイド移動時の追加試験32件](review/findings/implementation-round4-001-recheck-moved-guide-for-waiting-note.md)もすべて成功した。
* **補足検証**：一時コピーで第3ラウンドの再現テスト3件が成功した。書き込み反映後の例外、3つのメモの連続切り替え、待機中に別フォルダーやガイド自身を保存先に変更した場合も確認した（追加7件成功）。
* **その他の検証**：型チェック、本番ビルド、`git diff --check`、AIco 診断、`node scripts/release.mjs check v2.0.0` が成功した。
* **未検証項目と人の判断結果**：Obsidian デスクトップ・モバイルの実機と実際の Vault での動作は未確認である。2026-12-28 に、Vault API のモックを使った[回帰テスト](../../../scripts/scratchpad.test.mjs)と[独立再確認](review/index.md)の結果に基づいて完了するとの承認を受けた。
* **公開状況**：次版は未公開である。更新前の退避方法は[リリースノート原稿](../../../CHANGELOG.md#unreleased)に記載した。
* **プロジェクト側設計書・仕様書の更新確認**：[初期化フロー](../../../docs/architecture/01.Architecture.md)と[ガイドの更新条件](../../../docs/architecture/04.Non-Functional.md)を更新した。
* **ADR の要否判断**：設定形式やリリース方式の変更を伴わないため不要と判断した（[判断ログ](plan.md#判断ログ)）。
* **関連記録への導線確認**：AIco の `doctor --strict` で議事録とチケットの相互参照および相対リンクを確認した。

## 親子チケット・関連

* [議事録：既存の Vault で JotLine の書式ガイドが古いまま残るのを防ぐには](../../02.discussions/20261226-101606-discussion-keep-vault-guide-current.md)
* [ガイドの自動配置仕様](../../../docs/architecture/04.Non-Functional.md)
* [初期生成処理](../../../src/main.ts)と[スクラッチパッドのテスト](../../../scripts/scratchpad.test.mjs)
* [配布ガイド](../../../_jotline.readme.md)と[同梱テンプレート](../../../src/templates/readmeTemplate.ts)

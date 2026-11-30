---
id: 20261130-220253-ticket-fix-github-release-tag-filter
title: GitHub Actions リリースワークフローのタグフィルタ構文エラーを修正する
status: done
created: 2026-11-30 22:02:53
updated: 2026-11-30 22:09:30
phase: closing
phase_status: done
branch: feature/20261130-220253-ticket-fix-github-release-tag-filter
parent: null
children: []
discussions: []
adrs: []
---

# GitHub Actions リリースワークフローのタグフィルタ構文エラーを修正する

## 概要

`.github/workflows/release.yml` の `on.push.tags` に記述した否定パターン `!v*+*` が、GitHub Actions のフィルタパターン仕様上（`+` は直前文字の 1 回以上の繰り返しを表す特殊文字のため `*+` が構文エラー）無効となり、ワークフローのロード時に `startup_failure`（`push event contained invalid tags patterns: !v*+*`）が発生している。  
`on.push.tags` を GitHub Actions 公式仕様に沿った有効なパターン `v[0-9]+.[0-9]+.[0-9]+` へ修正し、テストおよび関連ドキュメント（`workflow_dispatch` 実行時の `Use workflow from: main` 注意点を含む）を更新する。

## AC（受け入れ条件）

* [x] `.github/workflows/release.yml` の `on.push.tags` を `"v[0-9]+.[0-9]+.[0-9]+"` に修正し、GitHub Actions で構文エラーとなる `!v*+*`（および不要な否定パターン）を除去する。
* [x] `scripts/github-release-workflow.test.mjs` を更新し、`on.push.tags` に `"v[0-9]+.[0-9]+.[0-9]+"` が設定されていること、および GitHub Actions で不正となる `*+` パターンを含まないことを検証する。
* [x] `docs/architecture/05.Build-and-Release.md` および `README.md` のタグフィルタ記述を最新化し、`workflow_dispatch` 手動実行時に `Use workflow from` を `main`（デフォルトブランチ）のままにして `tag` 入力欄へ対象タグを指定する手順を明記する。
* [x] 既存の GitLab CI リリースパイプラインに影響を与えず、全自動検証（YAML 構文検証・`npm test`・`npx tsc --noEmit`・`npm run build`・`./tools/aico.sh doctor --strict`）および独立レビューを通過する。

## DoR（着手合意）

* **任せる範囲**：修正計画策定・ワークフロー修正・テスト更新・ドキュメント更新・独立レビュー／再確認・クローズ・MR 作成・CI 通過後のスカッシュマージまで一括委任。
* **未決事項**：なし
* **着手合意**：合意済み（2026-11-30、ユーザーより修正案承認・一括進行の指示あり）

## 現在地

* **状況**：修正・全自動検証（YAML 構文検証・16 ファイル / 178 件テスト・型チェック・ビルド・AIco 診断）・独立コンテキストレビュー（指摘 0 件）を完了し、作業ブランチ側のクローズを確定済み。
* **ブロッカー（確認待ち）**：なし
* **次に取る行動**：作業ブランチをプッシュして GitLab MR を作成し、CI 通過後にスカッシュマージして `main` 側の一覧再生成および GitHub 側反映確認を行う

## 変更ファイル

<!-- AICO:AUTO:BEGIN:changed-files -->

| 種別 | パス |
| :--- | :--- |
| `M` | `.github/workflows/release.yml` |
| `M` | `README.md` |
| `M` | `docs/architecture/05.Build-and-Release.md` |
| `M` | `scripts/github-release-workflow.test.mjs` |

<!-- AICO:AUTO:END:changed-files -->

## DoD（完了の定義）

* **AC 検証結果と根拠**：
  * AC1: `.github/workflows/release.yml` の `on.push.tags` を `"v[0-9]+.[0-9]+.[0-9]+"` に修正し、GitHub Actions 構文エラー原因だった `!v*+*` および不要な `!v*-*` を除去。PyYAML パースおよび GitHub Docs 仕様照合（独立レビュー指摘 0 件）で確認済み。
  * AC2: `scripts/github-release-workflow.test.mjs` で `on.push.tags` 配列が `["v[0-9]+.[0-9]+.[0-9]+"]` であること、および `*+` を含まないことを検証し、`npm test`（16 ファイル / 178 件）通過を確認済み。
  * AC3: `docs/architecture/05.Build-and-Release.md` と `README.md` のタグフィルタ記述を最新化し、`workflow_dispatch` 手動実行時に `Use workflow from` を `main` のままにして `tag` 入力欄へ対象タグを指定する手順を追記済み。
  * AC4: `.gitlab-ci.yml`・`scripts/release.mjs`・`scripts/release-lib.mjs` に変更がないことを確認し、`npm test`・`npx tsc --noEmit`・`npm run build`・`./tools/aico.sh doctor --strict`（OK=9, WARN=0, ERROR=0）・独立レビュー（指摘 0 件）をすべて通過済み。
* **未検証項目と人の判断結果**：GitHub 実ランナーでのワークフローロードおよび実行確認はマージ・ミラーリング後に実確認する前提（ユーザー承認済み）。
* **プロジェクト側設計書・仕様書の更新確認**：`docs/architecture/05.Build-and-Release.md`（4.1 節）および `README.md`（Releasing 節）を更新済み。
* **ADR の要否判断**：不要（ワークフローのタグフィルタ構文バグ修正と手順補足であり、設計方針の変更を伴わないため）。
* **関連記録への導線確認**：前チケット `../20261129-220041-ticket-github-release-workflow/index.md`・`docs/architecture/05.Build-and-Release.md`・`review/index.md` のリンク整合を確認済み。

## 親子チケット・関連

* 関連チケット：[GitHub側でバージョンタグによるリリース作成とアーティファクト公開を自動化する](../20261129-220041-ticket-github-release-workflow/index.md)
* 関連設計書：[ビルド・CI・リリース設計書](../../../../docs/architecture/05.Build-and-Release.md)

---
id: 20261129-220041-ticket-github-release-workflow
title: GitHub側でバージョンタグによるリリース作成とアーティファクト公開を自動化する
status: done
created: 2026-11-29 22:00:41
updated: 2026-11-29 22:34:40
phase: closing
phase_status: done
branch: feature/20261129-220041-ticket-github-release-workflow
parent: null
children: []
discussions: []
adrs: []
---

# GitHub側でバージョンタグによるリリース作成とアーティファクト公開を自動化する

## 概要

現在、GitLab CI（`.gitlab-ci.yml`・`scripts/release.mjs`）によりバージョンタグ（`vX.Y.Z`）のプッシュを起点とした検証・ビルド・GitLab Releases 作成（`main.js`・`manifest.json` の公開）を行っている。  
GitLab から GitHub（`https://github.com/sasaki819/JotLine.git`）へリポジトリをミラーリングしているため、GitHub 側でも同様にバージョンタグをトリガーとしてリリースページを自動生成し、配布用アーティファクト（`main.js`・`manifest.json`）を取得できるようにする。

## AC（受け入れ条件）

* [x] GitHub リポジトリ（`https://github.com/sasaki819/JotLine.git`）へバージョンタグ（`vX.Y.Z`）がプッシュ（ミラーリング含む）された際に、GitHub Actions のリリースワークフローが自動起動する。
* [x] ワークフロー内で既存の検証（`scripts/release.mjs check`・テスト・型チェック）およびプロダクションビルド（`npm run build`）を実行し、いずれかが失敗した場合はリリースを作成しない。
* [x] 検証・ビルド通過後、`CHANGELOG.md` の該当バージョン節を説明文として GitHub Release（`JotLine vX.Y.Z`）を作成し、`main.js` および `manifest.json` をリリースアセットとしてダウンロード可能にする。
* [x] 既存の GitLab CI リリースパイプライン（`.gitlab-ci.yml`・`scripts/release.mjs`）の動作に影響を与えず、`docs/architecture/05.Build-and-Release.md` に GitHub 側リリースの構成と手順を反映する。

## DoR（着手合意）

* **任せる範囲**：合意済み仕様（1-A〜4-A）にもとづく計画策定・設計書更新・GitHub Actions ワークフローおよび検証テスト実装・独立レビュー／再確認・クローズ・MR 作成・CI 通過後のスカッシュマージまで一括委任。
* **未決事項**：なし（全 4 項目を推奨案 A で確定済み）
* **着手合意**：合意済み（2026-11-29、ユーザーにより 1-A〜4-A すべて推奨案で合意）

## 現在地

* **状況**：実装・自動テスト（16 ファイル / 178 件）・YAML 構文検証・型チェック・本番ビルド・独立レビュー（指摘 0 件）・AIco 診断（OK=9, WARN=0, ERROR=0）をすべて完了し、作業ブランチ側のクローズを確定済み。
* **ブロッカー（確認待ち）**：なし
* **次に取る行動**：作業ブランチをプッシュして GitLab MR を作成し、CI パイプライン成功後にスカッシュマージして `main` 側の一覧再生成を行う

## 変更ファイル

<!-- AICO:AUTO:BEGIN:changed-files -->

| 種別 | パス |
| :--- | :--- |
| `A` | `.github/workflows/release.yml` |
| `M` | `CHANGELOG.md` |
| `M` | `README.md` |
| `M` | `docs/architecture/05.Build-and-Release.md` |
| `A` | `scripts/github-release-workflow.test.mjs` |

<!-- AICO:AUTO:END:changed-files -->

## DoD（完了の定義）

* **AC 検証結果と根拠**：
  * AC1: `.github/workflows/release.yml` に `push.tags`（`v[0-9]*.*.*`、`!v*-*`、`!v*+*`）および `workflow_dispatch`（`inputs.tag`）を定義し、`python3 -c 'import yaml; ...'` および `scripts/github-release-workflow.test.mjs` で構文・トリガー・厳密タグ検証（改行インジェクション拒否含む）を確認済み。
  * AC2: `verify_and_build`（`contents: read`）で `node scripts/release.mjs check "$RELEASE_TAG"`・`npm ci`・`npm test`・`npx tsc --noEmit`・`npm run build` を実行し、`release`（`needs: verify_and_build`、`contents: write`）でのみ公開する分離構成を実装・検証済み。
  * AC3: `scripts/release-lib.mjs` による `CHANGELOG.md` 抽出と `main.js`・`manifest.json` 存在検証を実スクリプト実行テストで確認し、`gh release create --repo "$GITHUB_REPOSITORY" --title "JotLine $RELEASE_TAG" --notes-file ... --verify-tag` でアセット付きリリースを作成する構成を独立レビュー（指摘 0 件）で確認済み。
  * AC4: `git diff d7d5692 -- .gitlab-ci.yml scripts/release.mjs scripts/release-lib.mjs` の無変更を確認し、`docs/architecture/05.Build-and-Release.md`・`README.md`・`CHANGELOG.md` を更新済み。全自動検証（`npm test` 16 ファイル / 178 件、`npx tsc --noEmit`、`npm run build`、`./tools/aico.sh doctor --strict` OK=9/WARN=0/ERROR=0）通過済み。
* **未検証項目と人の判断結果**：GitHub 実リポジトリ（`https://github.com/sasaki819/JotLine.git`）でのタグプッシュ発火・`workflow_dispatch` 実実行確認および GitLab Push Mirroring タグ転送実設定確認は未実施（ユーザー事前合意 4-A により、自動テスト・YAML 構文検証・独立レビュー通過をもって完了とする判断済み）。
* **プロジェクト側設計書・仕様書の更新確認**：`docs/architecture/05.Build-and-Release.md`（第 4 節「GitHub Releases（GitHub Actions）」追加、概要・Mermaid フロー図・最小権限設計・`workflow_dispatch` 遡及手順・GitLab ミラーリング前提反映）および `README.md`・`CHANGELOG.md` を更新済み。
* **ADR の要否判断**：不要（既存のビルド・リリース構成をミラー先 GitHub へ拡張する範囲であり、複数作業へ横断影響する新たな技術選定・方針転換を伴わないため）。
* **関連記録への導線確認**：`index.md` から `docs/architecture/05.Build-and-Release.md` への相対リンクおよび `review/index.md` の実施履歴を確認済み。

## 親子チケット・関連

* 対象ミラー先リポジトリ：`https://github.com/sasaki819/JotLine.git`
* 関連設計書：[ビルド・CI・リリース設計書](../../../../docs/architecture/05.Build-and-Release.md)
* 既存実装：`.gitlab-ci.yml`・`scripts/release.mjs`・`scripts/release-lib.mjs`

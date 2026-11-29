---
id: 20261129-220041-ticket-github-release-workflow
title: GitHub側でバージョンタグによるリリース作成とアーティファクト公開を自動化する
status: open
created: 2026-11-29 22:00:41
updated: 2026-11-29 22:01:00
phase: drafting
phase_status: working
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

* [ ] GitHub リポジトリ（`https://github.com/sasaki819/JotLine.git`）へバージョンタグ（`vX.Y.Z`）がプッシュ（ミラーリング含む）された際に、GitHub Actions のリリースワークフローが自動起動する。
* [ ] ワークフロー内で既存の検証（`scripts/release.mjs check`・テスト・型チェック）およびプロダクションビルド（`npm run build`）を実行し、いずれかが失敗した場合はリリースを作成しない。
* [ ] 検証・ビルド通過後、`CHANGELOG.md` の該当バージョン節を説明文として GitHub Release（`JotLine vX.Y.Z`）を作成し、`main.js` および `manifest.json` をリリースアセットとしてダウンロード可能にする。
* [ ] 既存の GitLab CI リリースパイプライン（`.gitlab-ci.yml`・`scripts/release.mjs`）の動作に影響を与えず、`docs/architecture/05.Build-and-Release.md` に GitHub 側リリースの構成と手順を反映する。

## DoR（着手合意）

* **任せる範囲**：未決事項の合意後、計画策定・GitHub Actions ワークフロー（`.github/workflows/`）および必要に応じた補助スクリプト／テストの実装・設計書更新・独立レビューまで。
* **未決事項**：
  * バージョンタグ時のみリリースワークフローを実行するか、通常プッシュ／PR でも GitHub 側 CI を回すか。
  * 手動実行（`workflow_dispatch`）や既存タグへのバックフィル対応を含めるか。
  * `README.md` のダウンロード案内に GitHub Releases のリンクを併記するか。
  * 実機確認（GitHub 上での実タグによるワークフロー実行確認）を完了条件に含めるか、自動テスト・構文検証で代替するか。
* **着手合意**：未合意

## 現在地

* **状況**：統合ブランチ `main` 上で起票完了（概要・AC・DoR 初版を記入済み、未コミット）
* **ブロッカー（確認待ち）**：DoR の未決事項の確認と着手合意待ち
* **次に取る行動**：起票内容のコミットまたは `aico-ticket-start` による着手合意・作業ブランチ作成へ進む

## 変更ファイル

<!-- AICO:AUTO:BEGIN:changed-files -->

変更されたプロジェクト資産はない。

<!-- AICO:AUTO:END:changed-files -->

## DoD（完了の定義）

* **AC 検証結果と根拠**：未実施
* **未検証項目と人の判断結果**：なし
* **プロジェクト側設計書・仕様書の更新確認**：未確認（`docs/architecture/05.Build-and-Release.md` の更新要否を確認する）
* **ADR の要否判断**：未確認（不要時は理由、作成時は相対リンクを記載する）
* **関連記録への導線確認**：未確認

## 親子チケット・関連

* 対象ミラー先リポジトリ：`https://github.com/sasaki819/JotLine.git`
* 関連設計書：[ビルド・CI・リリース設計書](../../../docs/architecture/05.Build-and-Release.md)
* 既存実装：`.gitlab-ci.yml`・`scripts/release.mjs`・`scripts/release-lib.mjs`

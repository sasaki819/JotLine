# 作業計画

## 合意した仕様

* **原因**: `.github/workflows/release.yml` の `on.push.tags` に記述した `"!v*+*"` において、GitHub Actions のフィルタパターン仕様では `+` が「直前文字の 1 回以上の繰り返し」を表す特殊文字であるため `*+` が構文エラー（`push event contained invalid tags patterns: !v*+*`）となり、`startup_failure` を引き起こしていた。
* **修正方針**:
  1. `.github/workflows/release.yml` の `on.push.tags` を GitHub Actions 公式の SemVer フィルタパターン `"v[0-9]+.[0-9]+.[0-9]+"` の 1 行へ修正する（否定パターン不要で `vX.Y.Z` のみに一致する）。
  2. `scripts/github-release-workflow.test.mjs` を更新し、`on.push.tags` の項目一覧を抽出して `"v[0-9]+.[0-9]+.[0-9]+"` が設定されていること、および GitHub Actions フィルタで無効となる `*+` パターン等を含まないことを検証する。
  3. `docs/architecture/05.Build-and-Release.md` および `README.md` のタグパターン記述を `v[0-9]+.[0-9]+.[0-9]+` へ更新し、`workflow_dispatch` による既存タグ遡及リリース時に `Use workflow from` を `main`（デフォルトブランチ）のままにして `tag` 入力欄へ既存タグ（例: `v1.0.0`）を入力する手順を明記する。
* **対象外**: GitLab CI 資産（`.gitlab-ci.yml`・`scripts/release.mjs`・`scripts/release-lib.mjs`）は変更しない。

## ステップ一覧

* [x] `.github/workflows/release.yml` の `on.push.tags` を `"v[0-9]+.[0-9]+.[0-9]+"` に修正する
* [x] `scripts/github-release-workflow.test.mjs` のタグフィルタ検証を更新する
* [x] `docs/architecture/05.Build-and-Release.md` および `README.md` を更新する
* [x] 全自動検証（YAML 構文検証・`npm test`・`npx tsc --noEmit`・`npm run build`・`./tools/aico.sh doctor --strict`）を通過させる
* [x] 独立コンテキストレビュー（`aico-review`）を実施し、クローズ・MR 作成・CI 通過後のスカッシュマージまで完了する

## 検証方針

* **自動テスト（Vitest）**: `scripts/github-release-workflow.test.mjs` を含む全テストを実行し、`on.push.tags` の構成と無効パターン（`*+` 等）非混入、および既存のタグ検証・ノート抽出・セキュリティ検証がすべて通ることを確認する。
* **構文・型・ビルド・AIco 診断**: PyYAML による `.github/workflows/release.yml` パース、`npx tsc --noEmit`、`npm run build`、`./tools/aico.sh doctor --strict` を実行する。
* **マージ後確認**: GitLab から GitHub へのミラーリング完了後、通常プッシュでの `startup_failure` が解消されていることを確認する。

## 判断ログ

* **否定パターンの廃止と `v[0-9]+.[0-9]+.[0-9]+` の採用**: GitHub Actions 公式ドキュメント「Workflow syntax for GitHub Actions — Filter pattern cheat sheet / Patterns to match branches and tags」では `[0-9]+` による SemVer パターン（例: `v[12].[0-9]+.[0-9]+`）が推奨されており、`v[0-9]+.[0-9]+.[0-9]+` 単体でプレリリース（`-beta.1`）やビルドメタデータ（`+meta`）を含まない `vX.Y.Z` のみに一致するため、否定パターンを併用する必要がない。

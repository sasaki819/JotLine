# 作業計画

## 合意した仕様

* **対象リポジトリ**: `https://github.com/sasaki819/JotLine.git`（GitLab `open/jotline` からのミラーリング先）
* **トリガー方針（1-A・2-A）**:
  * GitHub Actions ワークフロー `.github/workflows/release.yml` を追加し、バージョンタグのプッシュ（`tags: ["v[0-9]*.*.*", "!v*-*", "!v*+*"]`）時のみ自動実行する（通常のプッシュ／PR の CI は既存 GitLab CI が担う）。
  * 手動実行（`workflow_dispatch`、入力 `tag`）にも対応し、既存タグ（例: `v1.0.0`）への遡及リリース作成や再実行を可能にする。
* **ジョブ構成とセキュリティ設計**:
  * **ジョブ 1: `verify_and_build`**（`permissions: contents: read`）
    1. イベント種別（`push` / `workflow_dispatch`）から対象タグを解決し、環境変数経由で厳密に `^v[0-9]+\.[0-9]+\.[0-9]+$` を検証（`${{ inputs.tag }}` 等を `run:` シェルへ直接展開しない）。
    2. `actions/checkout@v4` で検証済みタグ（`refs/tags/<tag>`）をチェックアウトする。これにより `workflow_dispatch` で過去タグ（例: `v1.0.0`）を指定した場合も対象タグ時点のコミットをビルドできる。
    3. `actions/setup-node@v4`（Node.js 24、`cache: "npm"`）をセットアップ。
    4. `node scripts/release.mjs check "$RELEASE_TAG"`（タグ形式・`manifest.json`・`package.json`・`CHANGELOG.md` 整合検証）を実行。
    5. `npm ci`、`npm test`、`npx tsc --noEmit`、`npm run build` を実行。
    6. `scripts/release-lib.mjs` の `validateRelease` と `RELEASE_FILES` を用いてリリースノートを `$RUNNER_TEMP/release-notes.md` へ出力し、`main.js`・`manifest.json` の存在を検証する（`v1.0.0` 時点の `scripts/release-lib.mjs` にも同一関数が存在するため、過去タグでも互換動作する）。
    7. `actions/upload-artifact@v4` で配布物（`main.js`・`manifest.json`、保持 30 日）とリリースノート（保持 1 日）を受け渡す。
  * **ジョブ 2: `release`**（`needs: verify_and_build`、`permissions: contents: write`）
    1. アーティファクト（配布物およびリリースノート）をダウンロードする。
    2. ランナー標準の `gh` CLI と組み込み `GITHUB_TOKEN`（追加シークレット不要）により、`gh release create "$RELEASE_TAG" ... --repo "$GITHUB_REPOSITORY" --title "JotLine $RELEASE_TAG" --notes-file ... --verify-tag` を実行して GitHub Release とアセット（`main.js`・`manifest.json`）を作成する。
  * `concurrency`（`group: release-<tag>`, `cancel-in-progress: false`）で同一タグに対する同時実行競合を防止する。
* **既存 GitLab CI との非干渉**:
  * `.gitlab-ci.yml`・`scripts/release.mjs`・`scripts/release-lib.mjs` は変更せず、既存 GitLab CI リリースパイプラインへの影響をゼロにする。
* **ドキュメント更新範囲（3-A）**:
  * `docs/architecture/05.Build-and-Release.md` に GitHub Actions リリースワークフローの構成・セキュリティ・`workflow_dispatch` 手順を追記する。
  * `README.md` のインストール案内（GitHub Releases リンク・直接ダウンロード URL）および Releasing 節を更新する。
  * `CHANGELOG.md` 冒頭のリリースノート利用先表記に GitHub Releases を併記する。
* **対象外（4-A）**:
  * GitHub 実リポジトリ上での実タグ発火／`workflow_dispatch` 実行確認は未検証事項として扱い、自動テスト・構文検証・型チェック・ビルド・独立レビュー通過をもって完了とする。

## ステップ一覧

* [x] `.github/workflows/release.yml` を新規作成する
* [x] ワークフロー構文・セキュリティ・タグ検証・ノート抽出・過去タグ（`v1.0.0`）互換性を検証する自動テスト `scripts/github-release-workflow.test.mjs` を作成する
* [x] `docs/architecture/05.Build-and-Release.md`・`README.md`・`CHANGELOG.md` を更新する
* [x] 全自動検証（`npm test`・`npx tsc --noEmit`・`npm run build`・`./tools/aico.sh doctor --strict`）を通過させる
* [x] 独立コンテキストのレビュー（`aico-review`）および指摘対応・再確認（`aico-review-recheck`）を実施し、チケットをクローズして MR 作成・マージまで完了する

## 検証方針

* **自動テスト（Vitest）**:
  * `scripts/github-release-workflow.test.mjs` を追加し、以下を検証する:
    * `.github/workflows/release.yml` が有効な構文であり、必須トリガー（`push.tags` の `v[0-9]*.*.*` / `!v*-*`、`workflow_dispatch.inputs.tag`）、`concurrency`、最小権限（`verify_and_build` は `contents: read`、`release` は `contents: write`）、Node.js 24 指定、`actions/checkout@v4` の `refs/tags/...` チェックアウト、`release.mjs check`・`npm test`・`npx tsc --noEmit`・`npm run build` の実行順序、および `gh release create` の `--verify-tag`・`--repo`・`main.js` / `manifest.json` アセット指定を満たすこと。
    * `run:` スクリプト内に `${{ inputs.` や `${{ github.ref_name` が直接展開されていないこと（コマンドインジェクション防止）。
    * ワークフロー内のタグ検証ロジックおよびリリースノート抽出スクリプトが、`v1.0.0` 相当のファイルと不正タグ／バージョン不一致に対して期待通り成功・失敗すること。
  * 既存の `scripts/release-lib.test.mjs` を含む全テストが引き続き通過すること。
* **機械検証**: `npm test`、`npx tsc --noEmit`、`npm run build`、`./tools/aico.sh doctor --strict`。
* **対象環境**: Linux（Node.js 24 + Vitest）。GitHub Actions 実ランナーでの実行確認は事前合意により対象外（未検証事項として記録）。

## 判断ログ

* **過去タグ（`v1.0.0`）との互換性確保**: `workflow_dispatch` で既存タグ `v1.0.0` を指定してチェックアウトした際、`v1.0.0` 時点の `scripts/release.mjs` には新サブコマンドが存在しない。一方 `scripts/release.mjs check` と `scripts/release-lib.mjs`（`validateRelease`・`RELEASE_FILES`）は `v1.0.0` 時点から同一仕様で存在するため、ノート抽出とアセット確認に既存の `scripts/release-lib.mjs` を呼び出し、公開にはランナー標準の `gh release create` を使う構成とした。これにより既存 GitLab CI スクリプトを無変更に保ちつつ、過去タグの遡及リリースも確実に動作する。
* **ジョブ分離による最小権限化**: テスト・ビルドを行う `verify_and_build` ジョブは `contents: read` のみとし、実際に `gh release create` を叩く `release` ジョブのみ `contents: write` とすることで、ビルド時の依存パッケージに書き込み権限トークンが露出しない構成とした。

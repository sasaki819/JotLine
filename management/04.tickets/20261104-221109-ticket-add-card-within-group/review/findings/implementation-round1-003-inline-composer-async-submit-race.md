---
id: implementation-round1-003-inline-composer-async-submit-race
title: 非同期保存中の Escape 操作および別ターゲット切替時に競合・誤閉鎖が起きる
status: done
created: 2026-11-29 18:27:25
updated: 2026-11-29 21:52:00
severity: major
reviewer: Ticket 5 Independent Reviewer (subagent 330b7ad16272a7e767845a66a7a8af3a)
---

# 非同期保存中の Escape 操作および別ターゲット切替時に競合・誤閉鎖が起きる

## 対象

`src/ui/InlineCardComposer.svelte`、`scripts/inline-card-add.test.mjs`（比較基点: `40856ec11d46ef86aef772d479b6f5e96aec85d4`）

## 指摘内容と根拠

非同期保存中（`isSubmitting === true`）に `Escape` キーで入力欄を閉じられてしまう点、および保存完了前に別ターゲットへ切り替えた際に旧コンポーザーの完了で `onCancel()` が呼ばれて新コンポーザーを誤って閉じる競合があった。

## 採否判断（人間選別）

採用（`in-progress`）。非同期操作時のデータ消失・誤閉鎖を防ぐため修正する。

## 修正内容

`src/ui/InlineCardComposer.svelte` に `onDestroy` による `isDestroyed` ガードと `handleKeyDown` の `isSubmitting` ガード（`Escape` / `Enter` の抑止）を追加し、`scripts/inline-card-add.test.mjs` に遅延 Promise による競合回帰テストと `Ctrl+Z` 非干渉テストを追加。

## 独立再確認結果

解消を確認（Ticket 5 Independent Rechecker / subagent `de397be58ed8d3b6ccc56c2092f8bea1`）。`src/ui/InlineCardComposer.svelte` の `isDestroyed` / `isSubmitting` ガードおよび `scripts/inline-card-add.test.mjs` の非同期競合・`Ctrl+Z` 回帰テスト通過を実物照合。実行環境: Linux / Node.js v24.13.1 / Vitest + JSDOM。未確認事項: Obsidian 実機確認（事前合意対象外）。

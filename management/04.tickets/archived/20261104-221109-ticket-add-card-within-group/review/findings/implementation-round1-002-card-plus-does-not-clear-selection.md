---
id: implementation-round1-002-card-plus-does-not-clear-selection
title: カードアクション「＋」から入力欄を開いた際に選択状態が解除されない
status: done
created: 2026-11-29 18:27:25
updated: 2026-11-29 21:52:00
severity: major
reviewer: Ticket 5 Independent Reviewer (subagent 330b7ad16272a7e767845a66a7a8af3a)
---

# カードアクション「＋」から入力欄を開いた際に選択状態が解除されない

## 対象

`src/ui/App.svelte`（`toggleAddAfterCard`）、`scripts/inline-card-add.test.mjs`（比較基点: `40856ec11d46ef86aef772d479b6f5e96aec85d4`）

## 指摘内容と根拠

単一右クリックメニュー「下にカードを追加」では `clearSelection()` を呼んでいたが、カードアクション「＋」の `toggleAddAfterCard` では呼んでおらず、選択状態と選択バーが残ったままになっていた（`plan.md` 仕様との不整合）。

## 採否判断（人間選別）

採用（`in-progress`）。入口間で挙動を統一するため修正する。

## 修正内容

`src/ui/App.svelte` の `toggleAddAfterCard` で新規に開く分岐に `clearSelection()` を追加し、`scripts/inline-card-add.test.mjs` にカードアクション「＋」での選択解除テストを追加。

## 独立再確認結果

解消を確認（Ticket 5 Independent Rechecker / subagent `de397be58ed8d3b6ccc56c2092f8bea1`）。`src/ui/App.svelte` の `toggleAddAfterCard` での `clearSelection()` 呼び出しおよび `scripts/inline-card-add.test.mjs` の回帰テスト通過を実物照合。実行環境: Linux / Node.js v24.13.1 / Vitest + JSDOM。未確認事項: Obsidian 実機確認（事前合意対象外）。

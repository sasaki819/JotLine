---
id: implementation-round1-001-save-failure-destroys-composer
title: 保存失敗時のロールバックで ID が再採番されインライン入力欄と入力内容が消失する
status: done
created: 2026-11-29 18:27:24
updated: 2026-11-29 21:52:00
severity: critical
reviewer: Ticket 5 Independent Reviewer (subagent 330b7ad16272a7e767845a66a7a8af3a)
---

# 保存失敗時のロールバックで ID が再採番されインライン入力欄と入力内容が消失する

## 対象

`src/store.ts`（`applyChange` / `addCardToGroup` / `addCardAfter`）、`src/ui/App.svelte`、`scripts/inline-card-add.test.mjs`（比較基点: `40856ec11d46ef86aef772d479b6f5e96aec85d4`）

## 指摘内容と根拠

`addCardToGroup` / `addCardAfter` が `applyChange` 経由で失敗時に `parseJotDocument(this.currentText)` でロールバックしていたため、全グループ・全カードの ID が再採番され、`pruneInlineAddTarget` と `{#each}` のキー不一致により DOM 上のインライン入力欄と入力内容が破棄されていた。また `inline-card-add.test.mjs` は DOM から切り離された旧要素を参照する偽陽性だった。

## 採否判断（人間選別）

採用（`in-progress`）。`plan.md`・設計書の保存失敗時下書き保持要件に反する致命的不具合のため修正する。

## 修正内容

`src/store.ts` に ID を再採番しない `applyChangePreservingIdsOnFailure` を追加して `addCardToGroup` / `addCardAfter` から使用（クローン上でミューテーション→保存成功時のみ `this.doc.set`）。`scripts/inline-card-add.test.mjs` をライブ DOM（`document.querySelector` + `isConnected`）検証かつ `group-end` / `after-card` 両方の保存失敗・再送信成功テストへ更新。

## 独立再確認結果

解消を確認（Ticket 5 Independent Rechecker / subagent `de397be58ed8d3b6ccc56c2092f8bea1`）。`src/store.ts` の `applyChangePreservingIdsOnFailure` により保存失敗時に ID 再採番が起きないこと、および `scripts/inline-card-add.test.mjs` のライブ DOM 検証＋再送信成功テスト通過を実物照合。実行環境: Linux / Node.js v24.13.1 / Vitest + JSDOM。未確認事項: Obsidian 実機確認（事前合意対象外）。

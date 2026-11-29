---
id: implementation-round1-005-stale-reply-docs-in-readme
title: 廃止した返信機能の記述が README.md と同梱 _jotline.readme.md に残存している
status: done
created: 2026-11-29 18:27:25
updated: 2026-11-29 21:52:00
severity: minor
reviewer: Ticket 5 Independent Reviewer (subagent 330b7ad16272a7e767845a66a7a8af3a)
---

# 廃止した返信機能の記述が README.md と同梱 _jotline.readme.md に残存している

## 対象

`README.md`、`_jotline.readme.md`（比較基点: `40856ec11d46ef86aef772d479b6f5e96aec85d4`）

## 指摘内容と根拠

廃止した返信機能の記述が `README.md` と同梱 `_jotline.readme.md` に残存し、新規追加機能（グループヘッダー `+`・カード直下 `+`・右クリックメニュー「下にカードを追加」・インライン入力欄の `[[` 補完と `Cmd/Ctrl+Z`）の記述が未反映だった。

## 採否判断（人間選別）

採用（`in-progress`）。ドキュメント整合性維持のため修正する。

## 修正内容

`README.md` から返信機能の記述を削除しインラインカード追加仕様を反映。`_jotline.readme.md` を修正後の `src/templates/readmeTemplate.ts` と完全同期。

## 独立再確認結果

解消を確認（Ticket 5 Independent Rechecker / subagent `de397be58ed8d3b6ccc56c2092f8bea1`）。`README.md` の返信記述除去・新機能反映および `_jotline.readme.md` と `JOTLINE_README_CONTENT` の完全一致（1698 文字）を実物照合。実行環境: Linux / Node.js v24.13.1。

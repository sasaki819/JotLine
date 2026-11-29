---
id: implementation-round1-004-readme-template-unescaped-newline
title: readmeTemplate.ts の改行エスケープ漏れにより生成 Markdown のインラインコードが破損する
status: done
created: 2026-11-29 18:27:25
updated: 2026-11-29 21:52:00
severity: minor
reviewer: Ticket 5 Independent Reviewer (subagent 330b7ad16272a7e767845a66a7a8af3a)
---

# readmeTemplate.ts の改行エスケープ漏れにより生成 Markdown のインラインコードが破損する

## 対象

`src/templates/readmeTemplate.ts:63`（比較基点: `40856ec11d46ef86aef772d479b6f5e96aec85d4`）

## 指摘内容と根拠

63 行目のテンプレートリテラル内で `\n` がエスケープ不足（単一バックスラッシュ）になっており、生成 Markdown のインラインコード内に実改行が混入して崩れていた。

## 採否判断（人間選別）

採用（`in-progress`）。自動生成ドキュメント破損を防ぐため修正する。

## 修正内容

`src/templates/readmeTemplate.ts` の該当箇所を `\\n` へ修正。

## 独立再確認結果

解消を確認（Ticket 5 Independent Rechecker / subagent `de397be58ed8d3b6ccc56c2092f8bea1`）。`src/templates/readmeTemplate.ts:63` の `\\n` エスケープ修正と生成結果でのインラインコード正常出力を実物照合。実行環境: Linux / Node.js v24.13.1。

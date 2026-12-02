---
id: 20261201-110639-ticket-file-like-card-selection
title: クリックでカードを単一選択し、Shift で選択範囲を伸縮できるようにする
status: in-progress
created: 2026-12-01 11:06:39
updated: 2026-12-03 00:09:04
phase: implementation
phase_status: re-reviewing
branch: feature/20261201-110639-ticket-file-like-card-selection
parent: null
children: []
discussions:
  - 20261201-093641-discussion-file-like-card-selection
adrs: []
---

# クリックでカードを単一選択し、Shift で選択範囲を伸縮できるようにする

## 概要

カードを通常クリックで選択できるようにし、最初の1枚から修飾キーを押す手間を省く。
選択後は Ctrl／Cmd で1枚ずつ追加・解除でき、Shift で文書順の連続した範囲を選び直せるようにする。

## AC（受け入れ条件）

* [x] 通常クリックすると、そのカード1枚が選択され、次の範囲選択の起点になる。複数選択中でもその1枚に切り替わり、同じカードを再クリックしても選択を保つ。
* [x] Ctrl＋クリック（macOS では Cmd＋クリック）で未選択のカードを追加し、選択済みならそのカードだけを解除する。どちらの操作でも他のカードの選択を保つ。
* [x] Shift＋クリックで起点からクリックしたカードまでの両端を含む範囲に選択全体を置き換える。カードが文書順に A・B・C・D と並ぶとき、A をクリックし、Shift＋D、Shift＋B と操作すると、選択は A～D から A・B に縮まる。下から上に選ぶ場合も同じ規則を適用する。
* [x] 折りたたんだグループをまたぐ範囲選択では、その中のカードも選択件数と一括操作に含まれる。例えば A と D の間にある B・C を折りたたんでいても、A から D の範囲を選ぶと4枚をまとめてコピーできる。
* [x] 選択が空の状態で Shift＋クリックすると、その1枚だけを選んで新しい起点にする。Ctrl／Cmd で最後の1枚を解除した直後や、余白クリックで全解除した直後にも同じ動作になる。
* [x] タイムラインの背景やカード間・グループ間の余白をクリックすると選択と起点が解除され、選択バーが閉じる。リンク、ボタン、編集欄、グループ見出し、選択バーの操作は余白クリックの対象から除く。
* [x] 複数選択中は選択済みカードからのドラッグと右クリックで選択全体を扱える。本文のダブルクリック編集と、Esc または選択バーの解除ボタンによる全解除も利用できる。

## DoR（着手合意）

* **任せる範囲**：カード選択と余白クリックの処理、関連する UI テスト、操作仕様書と README の更新。
* **未決事項**：追加の仕様判断はない。
* **着手合意**：2026-12-02 に利用者が上記の受け入れ条件と作業範囲での着手を承認した。

## 現在地

* [独立再確認](review/index.md)で、採用した[送信ボタンの指摘](review/findings/implementation-round1-001-compact-send-button-clipped.md)の解消を確認した。差し戻し・新規指摘はいずれも0件である。
* 次の工程はチケットの完了承認である。

## 変更ファイル

<!-- AICO:AUTO:BEGIN:changed-files -->

| 種別 | パス |
| :--- | :--- |
| `M` | `README.md` |
| `M` | `docs/architecture/03.UI-UX-Specification.md` |
| `M` | `scripts/card-context-menu.test.mjs` |
| `M` | `scripts/inline-card-add.test.mjs` |
| `M` | `src/ui/App.svelte` |
| `M` | `src/ui/CardView.svelte` |
| `M` | `src/ui/InputBar.svelte` |

<!-- AICO:AUTO:END:changed-files -->

## DoD（完了の定義）

* **AC 検証結果と根拠**：7項目を自動検証した。実行環境・結果は[作業計画の検証結果](plan.md#検証結果)に記録した。
* **未検証項目と人の判断結果**：デスクトップ・モバイルの Obsidian 実機での操作は未確認。完了承認は今後の工程で行う。
* **プロジェクト側設計書・仕様書の更新確認**：[UI 操作仕様書](../../../docs/architecture/03.UI-UX-Specification.md)と [README](../../../README.md) を更新した。
* **ADR の要否判断**：不要。選択はビュー内で管理し、既存の文書順・保存形式・ドラッグの受け渡し方式を利用する。
* **関連記録への導線確認**：議事録・作業計画・操作仕様書へのリンクを確認した。

## 親子チケット・関連

* [カード選択の調査と仕様合意の議事録](../../02.discussions/20261201-093641-discussion-file-like-card-selection.md)

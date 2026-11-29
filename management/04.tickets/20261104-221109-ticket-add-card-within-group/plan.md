# 作業計画

## 合意した仕様

* **入力 UI 方式（1-A）**：
  * 追加対象の位置に共通のインライン入力欄コンポーネント（`src/ui/InlineCardComposer.svelte`）を展開する。
  * 複数行テキスト入力に対応し、`Enter` で送信、`Shift + Enter` で改行、`Escape` でキャンセル（IME 変換中の `Enter` / `Escape` は無視）、`[[` による内部リンク補完（`LinkSuggest`）を利用できる。
  * インライン追加入力欄の表示対象（`group-end` または `after-card`）は `App.svelte` で一元管理し、同時に最大 1 箇所のみ表示されるようにする。別箇所の追加ボタンを押すと既存入力欄を切り替えて新しい位置に開き、同じボタンを押すとトグルで閉じる。
  * 保存失敗時や空白のみの入力時は閉じずに入力内容を保持し、保存成功時に入力欄を閉じて新規カードを反映する。
  * Undo / Redo や外部変更によるドキュメント再読込時、または対象グループ／カードが削除された場合は入力欄を自動的に閉じる。
  * インライン入力欄内での `Cmd/Ctrl + Z` や `Escape` は入力欄側の操作を優先し、JotLine 全体の Undo / 選択解除と干渉しない。
* **操作の入口（2-A）**：
  * **グループ末尾への追加（AC 1）**：名前付きグループのヘッダー（`.jotline-group-actions`）に「＋（このグループにカードを追加）」ボタンを配置する。クリックすると、折りたたみ中のスレッドであれば自動で展開し、グループ末尾（カード 0 枚の空グループ含む）にインライン入力欄を表示する。
  * **任意カードの直後への追加（AC 2）**：各カードのアクションバーに「＋（下にカードを追加）」ボタンを配置し、さらに単一カードの右クリックメニューにも「下にカードを追加」項目を追加する。実行すると選択状態があれば解除したうえで、対象カードの直下（カード本体の外側）にインライン入力欄を表示し、送信時に同じ所属先（名前付きグループまたは未分類グループ）のまま対象カードの直後へ新しいカードを挿入する。
* **返信機能の廃止（ユーザー決定 3）**：
  * 既存の返信機能（カードアクションバーの「💬」ボタン、`CardView.svelte` の `.jotline-reply-container`、`JotStore.replyToCard`、および未分類カードへのカード追加と新規スレッド化を同時に行う挙動）を完全に廃止し、「下にカードを追加」へ一本化する。
  * 不要になった i18n キー（`REPLY_THREAD` / `REPLY_PLACEHOLDER` / `REPLY_SEND`）を削除し、新機能用の英日 i18n キーを追加する。
* **永続化・履歴整合（AC 3）**：
  * `src/parser.ts` に `insertCardAfterInDoc(doc, cardId, content)` を追加する。
  * `src/store.ts` に `addCardToGroup(groupId, content)` および `addCardAfter(cardId, content)` を `applyChange` 経由で実装し、Markdown シリアライズ・ファイル保存・再読み込み一致・保存失敗時ロールバック・1 操作 1 履歴の Undo / Redo を保証する。
* **対象外**：
  * Obsidian 実機上での目視・手動操作確認（Linux 環境のため自動テスト・型チェック・ビルドで代替する事前合意あり）。
  * インライン入力欄からの画像貼り付け・表自動変換（メイン入力バー専用機能として維持）。

## ステップ一覧

* [x] `docs/architecture/00.Overview.md`・`01.Architecture.md`・`03.UI-UX-Specification.md` および `src/templates/readmeTemplate.ts` から廃止した返信機能の記述を更新し、グループ／カード直下へのインライン追加仕様を反映する
* [x] `src/parser.ts` に `insertCardAfterInDoc` を追加し、`src/store.ts` で `replyToCard` を廃止して `addCardToGroup` / `addCardAfter` を実装する
* [x] `src/i18n/locales/en.ts`・`src/i18n/locales/ja.ts` の返信キーを廃止し、カード追加・インライン入力用キーを追加する
* [x] `src/ui/InlineCardComposer.svelte` を新規作成し、`src/ui/CardView.svelte`・`src/ui/GroupView.svelte`・`src/ui/App.svelte` にグループヘッダー「＋」・カード「＋」・単一右クリックメニュー「下にカードを追加」・返信機能廃止を実装する
* [x] 単体テスト（`src/parser.test.ts`・`src/store.test.ts`）を更新・追加し、JSDOM UI テスト（`scripts/inline-card-add.test.mjs`）を新規作成して全検証を通過させる
* [x] 独立レビューおよび必要に応じた修正・再確認を実施し、チケットをクローズする

## 検証方針

* **単体テスト（Vitest）**：
  * `src/parser.test.ts`: `insertCardAfterInDoc`（名前付きグループ先頭／中間／末尾、未分類グループ直後挿入、空白のみ・存在しない ID 時の `false`）。
  * `src/store.test.ts`: `addCardToGroup`・`addCardAfter` の正常挿入、再読み込み一致、Undo / Redo、保存失敗時ロールバック、空グループ・空白のみ・存在しない ID 時の非保存、`replyToCard` 削除後の既存クリーンアップテスト整合。
* **UI 結合テスト（JSDOM + Svelte + Vitest）**：
  * `scripts/inline-card-add.test.mjs`:
    * グループヘッダー「＋」から展開中・折りたたみ中・空グループ末尾へのカード追加（AC 1）
    * カードアクション「＋」および単一カード右クリックメニュー「下にカードを追加」から名前付き／未分類カード直後への挿入（AC 2、未分類カードが勝手にスレッド化されないことも確認）
    * `Enter` 送信、`Shift + Enter` 改行、IME 変換中無視、`Escape` キャンセル、`[[` リンク補完、保存失敗時の入力保持、単一入力欄排他制御、Undo / Redo 時の入力欄クリア、ファイル保存＆再パース一致（AC 3）、返信ボタン廃止確認
* **機械検証**：`npm test`、`npx tsc --noEmit`、`npm run build`、`./tools/aico.sh doctor --strict`。
* **対象環境**：Linux（Node.js + Vitest + JSDOM）。Obsidian 実機確認は対象外（事前合意済み）。

## 判断ログ

* **インライン追加入力欄の配置位置**：カード直後への追加では `<CardView />` の外側直下に配置することで、新しいカードが既存カード同士の「間」に入ることを視覚的に明示し、カード本体の選択ハイライトやドラッグ処理との干渉を避けた。
* **入力ターゲット状態の一元管理**：`App.svelte` に `inlineAddTarget` を集約することで、右クリックメニューからの起動・複数箇所同時オープンの防止・折りたたみスレッドの展開連動・Undo/外部変更時の一括クローズを簡潔に実装した。

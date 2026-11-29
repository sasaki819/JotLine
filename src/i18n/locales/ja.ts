/**
 * Japanese localization dictionary for JotLine
 */
import type en from "./en";

const ja: typeof en = {
	// App Header
	APP_TITLE: "JotLine",
	COPY_ALL: "全件コピー",
	COPY_ALL_TOOLTIP: "すべてのメモをMarkdownとしてコピー",
	OPEN_IN_EDITOR: "エディタ",
	OPEN_IN_EDITOR_TOOLTIP: "通常のMarkdownエディタで開く",
	UNDO_TOOLTIP: "元に戻す (Ctrl/Cmd+Z)",
	REDO_TOOLTIP: "やり直す (Ctrl/Cmd+Shift+Z)",

	// Empty State
	EMPTY_WELCOME_TITLE: "まだメモがありません",
	EMPTY_WELCOME_DESC: "下の入力欄に考えを入力して、すばやく記録しましょう。",

	// Selection Bar & Context Menu
	SELECTED_COUNT: (count: number) => `${count}件を選択中`,
	CLEAR_SELECTION: "選択を解除",
	GROUP_SELECTION: "選択したカードをグループ化",
	UNGROUP_SELECTION: "グループ化を解除（未分類に戻す）",
	COPY_SELECTION_TOOLTIP: "選択したカードをMarkdownとしてコピー",
	DELETE_SELECTION: "選択したカードを削除",

	// Context Menu items
	MENU_SEND_TO_GROUP: "グループへ移動",
	MENU_SEND_TO_GROUP_UNGROUP: "グループ解除",
	MENU_GROUP_MULTI: (count: number) => `選択した${count}枚をグループ化`,
	MENU_UNGROUP_MULTI: (count: number) => `選択した${count}枚のグループ化を解除`,
	MENU_COPY_MULTI: (count: number) => `選択した${count}枚をMarkdownコピー`,
	MENU_DELETE_MULTI: (count: number) => `選択した${count}枚を削除`,
	MENU_CLEAR_SELECTION: "選択を解除",
	MENU_CARD_ADD_BELOW: "下にカードを追加",
	MENU_CARD_GROUP: "このカードをグループ化",
	MENU_CARD_UNGROUP: "グループ化を解除（未分類に戻す）",
	MENU_CARD_COPY: "Markdownとしてコピー",
	MENU_CARD_DELETE: "カードを削除",

	// Thread / Group
	COLLAPSE_THREAD: "スレッドを折りたたむ",
	EXPAND_THREAD: "スレッドを展開する",
	RENAME_THREAD: "スレッド名を変更",
	DOUBLE_CLICK_TO_RENAME: "ダブルクリックで名前変更",
	SAVE: "保存",
	CANCEL: "キャンセル",
	ADD_CARD_TO_GROUP: "このグループにカードを追加",
	UNGROUP_THREAD_TOOLTIP: "グループ化を解除（未分類に戻す）",
	COPY_THREAD_TOOLTIP: "スレッドをMarkdownとしてコピー",
	DELETE_THREAD_TOOLTIP: "グループを削除（所属カードもすべて削除）",
	DROP_CARDS_HERE: "ここにカードをドロップして追加",

	// Card Actions
	DRAG_TO_REORDER: "ドラッグして並べ替え",
	MOVE_UP: "上へ移動",
	MOVE_DOWN: "下へ移動",
	MERGE_UP: "上のカードと統合",
	ADD_CARD_BELOW: "下にカードを追加",
	EDIT_CARD: "編集",
	COPY_CARD: "Markdownとしてコピー",
	DELETE_CARD: "カードを削除",

	// Inline Edit & Add
	SPLIT_CARD: "カーソル位置で分割",
	SAVE_EDIT: "保存 (Ctrl/Cmd+Enter)",
	CANCEL_EDIT: "キャンセル (Esc)",
	INLINE_ADD_PLACEHOLDER: "新しいカードを入力... (Enterで追加、Shift+Enterで改行)",
	ADD_CARD_SUBMIT: "追加",

	// Input Bar
	INPUT_PLACEHOLDER: "メモを入力... (Enterで送信、Shift+Enterで改行)",
	SEND_BUTTON: "送信 (Enter)",
	RESIZE_HANDLE_TOOLTIP: "ドラッグして入力欄の高さを変更",

	// Notices
	NOTICE_COPIED_ALL: (count: number) => `全${count}件のメモをコピーしました`,
	NOTICE_NO_NOTES_TO_COPY: "コピーするメモがありません",
	NOTICE_COPIED_SELECTION: (count: number) => `選択した${count}件のメモをコピーしました`,
	NOTICE_COPIED_CARD: "カードをクリップボードにコピーしました",
	NOTICE_COPIED_GROUP: (name: string) => `スレッド「${name}」をコピーしました`,
	NOTICE_GROUP_DELETED: (name: string) => `グループ「${name}」を削除しました`,
	NOTICE_MERGED: "上のカードと統合しました",
	NOTICE_NO_CARD_ABOVE: "統合できる上のカードがありません",
	NOTICE_CARD_SPLIT: "カードを2つに分割しました",
	NOTICE_SPLIT_HINT: "分割するにはテキスト内にカーソルを置いてください",
	NOTICE_IMAGE_ATTACHED: "画像をノートに添付しました",
	NOTICE_IMAGE_FAIL: "画像の保存に失敗しました",
	NOTICE_DROP_SAME_FILE: "同じファイルにはドロップできません",
	NOTICE_MOVE_SOURCE_NOT_REMOVED: "コピーしましたが、元の内容を削除できませんでした",
	NOTICE_DROP_INSERT_UNCONFIRMED: "挿入を確認できなかったため、元の内容は残しました",

	// Settings & Commands
	CMD_OPEN_SCRATCHPAD: "JotLine スクラッチパッドを開く",
	CMD_OPEN_CURRENT: "現在のノートをJotLineとして開く",
	CMD_UNDO: "元に戻す",
	CMD_REDO: "やり直す",
	SETTING_SCRATCHPAD_TITLE: "スクラッチパッド用ファイルパス",
	SETTING_SCRATCHPAD_DESC: "デフォルトのJotLineスクラッチパッドとして使用するMarkdownファイルのパス。",
	SETTING_AUTO_CREATE_TITLE: "ファイルの自動生成",
	SETTING_AUTO_CREATE_DESC: "スクラッチパッド用ファイルが存在しない場合に自動生成します。",
};

export default ja;

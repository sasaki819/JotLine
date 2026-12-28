import { Plugin, Notice, TFile, WorkspaceLeaf, Menu, Platform, MarkdownView, normalizePath, type Editor, type MarkdownFileInfo } from "obsidian";
import { get } from "svelte/store";
import { DEFAULT_SETTINGS, JotLineSettings } from "./types";
import { UNCLASSIFIED_GROUP_MARKER } from "./parser";
import { JotLineSettingTab } from "./settings";
import { JotLineView, VIEW_TYPE_JOTLINE } from "./ui/JotLineView";
import { JOTLINE_README_CONTENT } from "./templates/readmeTemplate";
import { t } from "./i18n";
import { getDragSource, startDrag, endDrag, isCopyDrop, JOTLINE_DRAG_MIME, type DragSource } from "./dnd";

const INITIAL_SCRATCHPAD_CONTENT = `${UNCLASSIFIED_GROUP_MARKER}\n`;
const GUIDE_FILENAME = "_jotline.readme.md";
type InitializationResult = void | "settings-changed" | "guide-unconfirmed";
type GuideSyncResult = InitializationResult | TFile;

/**
 * JotLine プラグインのメインクラス。
 * 
 * 【主な責務】:
 * 1. プラグインのライフサイクル管理（ロード時の設定初期化、ビュー登録、イベント登録）。
 * 2. コマンドパレット・リボンアイコン・ファイルコンテキストメニューへのアクション登録。
 * 3. スクラッチパッドの初期作成と同じフォルダーの書式ガイドの更新。
 * 4. 任意ノートおよびスクラッチパッドのJotLineビュー（ItemView）起動・切り替え。
 */
export default class JotLinePlugin extends Plugin {
	/** プラグインの設定状態 */
	settings: JotLineSettings = DEFAULT_SETTINGS;
	private readonly initializing = new Map<string, Promise<GuideSyncResult>>();
	private readonly syncingGuides = new Map<string, Promise<GuideSyncResult>>();

	/**
	 * プラグイン有効化時の初期化処理。
	 */
	async onload() {
		// 保存された設定データを読み込み
		await this.loadSettings();

		// Vault の準備が整ったら、スクラッチパッドと書式ガイドを確認する。
		if (this.settings.autoCreateScratchpad) {
			this.app.workspace.onLayoutReady(() => this.initDefaultFiles());
		}

		// 設定画面タブを登録
		this.addSettingTab(new JotLineSettingTab(this.app, this));

		// JotLine専用のカスタムItemView（Svelteアプリをホスト）を登録
		this.registerView(VIEW_TYPE_JOTLINE, (leaf) => new JotLineView(leaf, this));

		// 左側リボンにクイックアクセス用アイコン（吹き出しアイコン）を追加
		this.addRibbonIcon("message-square", t("CMD_OPEN_SCRATCHPAD"), () => {
			this.openScratchpad();
		});

		// コマンド登録: デフォルトスクラッチパッドを開く
		this.addCommand({
			id: "open-scratchpad",
			name: t("CMD_OPEN_SCRATCHPAD"),
			callback: () => {
				this.openScratchpad();
			},
		});

		// コマンド登録: 現在アクティブなMarkdownノートをJotLineビューとして開く
		this.addCommand({
			id: "open-active-as-jotline",
			name: t("CMD_OPEN_CURRENT"),
			checkCallback: (checking: boolean) => {
				const activeFile = this.app.workspace.getActiveFile();
				if (activeFile && activeFile.extension === "md") {
					if (!checking) {
						this.openFileAsJotLine(activeFile, false);
					}
					return true;
				}
				return false;
			},
		});

		// コマンド登録: アクティブなJotLineビューでアンドゥ／リドゥ（既定のホットキーは設定しない）
		this.addCommand({
			id: "jotline-undo",
			name: t("CMD_UNDO"),
			checkCallback: (checking: boolean) => this.runHistoryCommand("undo", checking),
		});
		this.addCommand({
			id: "jotline-redo",
			name: t("CMD_REDO"),
			checkCallback: (checking: boolean) => this.runHistoryCommand("redo", checking),
		});

		// ファイルツリーやタブヘッダーの右クリックメニューに「Open as JotLine」を追加
		this.registerEvent(
			this.app.workspace.on("file-menu", (menu: Menu, file) => {
				if (file instanceof TFile && file.extension === "md") {
					menu.addItem((item) => {
						item
							.setTitle(t("CMD_OPEN_CURRENT"))
							.setIcon("message-square")
							.onClick(() => {
								this.openFileAsJotLine(file, false);
							});
					});
				}
			})
		);

		// JotLineのカード・スレッドがエディタへドロップされたときの処理（同じファイルの禁止、移動時の元の削除）
		this.registerEvent(
			this.app.workspace.on("editor-drop", (evt, editor, info) => {
				this.handleEditorDrop(evt, editor, info);
			})
		);

		// エディタからのドラッグの開始・終了を監視（ドラッグセッションの記録・破棄）。
		// キャプチャ段階で受けるため、JotLineのカード・スレッドのドラッグ開始処理（バブリング段階）より先に実行される。
		this.registerDomEvent(document, "dragstart", (evt) => this.handleDocumentDragStart(evt), { capture: true });
		this.registerDomEvent(document, "dragend", () => endDrag(), { capture: true });

		console.log("JotLine plugin loaded");
	}

	/**
	 * プラグイン無効化時の終了処理。
	 */
	onunload() {
		console.log("JotLine plugin unloaded");
	}

	/**
	 * アンドゥ／リドゥコマンドの checkCallback。
	 * アクティブなビューがJotLineビューで、実行できる履歴がある場合だけ有効にします。
	 *
	 * @param action "undo" または "redo"
	 * @param checking true の場合は実行可否の判定のみ
	 * @returns コマンドを実行可能な場合は true
	 */
	private runHistoryCommand(action: "undo" | "redo", checking: boolean): boolean {
		const store = this.app.workspace.getActiveViewOfType(JotLineView)?.store;
		if (!store) return false;
		const state = get(store.historyState);
		if (!(action === "undo" ? state.canUndo : state.canRedo)) return false;
		if (!checking) {
			if (action === "undo") {
				store.undo();
			} else {
				store.redo();
			}
		}
		return true;
	}

	/**
	 * ドラッグの開始を監視し、エディタ（ソースモード／ライブプレビュー）で選択したテキストのドラッグであれば、
	 * ドラッグセッションを開始します。
	 *
	 * まず前のセッションを破棄します。JotLineのカード・スレッドのドラッグの場合は、
	 * この後に各コンポーネントがセッションを開始します。
	 */
	private handleDocumentDragStart(evt: DragEvent) {
		endDrag();
		const target = evt.target;
		if (!(target instanceof Node)) return;

		for (const leaf of this.app.workspace.getLeavesOfType("markdown")) {
			const view = leaf.view;
			if (!(view instanceof MarkdownView) || !view.containerEl.contains(target)) continue;
			// 読み取りビューからのドラッグは対象外
			if (view.getMode() !== "source" || !view.file) return;

			const editor = view.editor;
			const from = editor.getCursor("from");
			const to = editor.getCursor("to");
			const text = editor.getRange(from, to);
			// 選択範囲が空（リンクやファイルのドラッグなど）は対象外
			if (!text) return;

			startDrag({ kind: "editor", editor, filePath: view.file.path, from, to, text });
			return;
		}
	}

	/**
	 * JotLineのカード・スレッドがエディタへドロップされたときの処理。
	 *
	 * - 挿入そのものは、エディタの標準動作（`text/plain` の挿入）に任せます。
	 * - ドロップ先がドラッグ元と同じファイルなら、挿入を止めて通知します。
	 * - 移動（修飾キーなし）の場合は、エディタの挿入が終わった後で挿入を確かめ、元のJotLineビューから削除します。
	 */
	private handleEditorDrop(evt: DragEvent, editor: Editor, info: MarkdownView | MarkdownFileInfo) {
		if (evt.defaultPrevented) return;
		const source = getDragSource();
		if (!source || source.kind === "editor") return;
		if (!evt.dataTransfer?.types.includes(JOTLINE_DRAG_MIME)) return;

		if (info.file?.path === source.filePath) {
			evt.preventDefault();
			new Notice(t("NOTICE_DROP_SAME_FILE"));
			return;
		}

		if (isCopyDrop(evt, Platform.isMacOS)) return;

		// エディタの挿入処理が終わった後で、挿入を確かめてから元を削除する
		window.setTimeout(() => {
			this.removeMovedSource(source, editor);
		}, 0);
	}

	/**
	 * エディタへ移動したJotLineのカード・スレッドを、元のJotLineビューから削除します。
	 * 挿入したテキストが空の場合（何も挿入されない）や、エディタの内容に含まれていない場合は、元を削除しません。
	 */
	private async removeMovedSource(source: Exclude<DragSource, { kind: "editor" }>, editor: Editor) {
		if (!source.text || !editor.getValue().includes(source.text)) {
			new Notice(t("NOTICE_DROP_INSERT_UNCONFIRMED"));
			return;
		}
		const removed =
			source.kind === "cards"
				? await source.store.removeCards(source.cardIds)
				: await source.store.removeGroup(source.groupId);
		if (!removed) {
			new Notice(t("NOTICE_MOVE_SOURCE_NOT_REMOVED"));
		}
	}

	/**
	 * 保存された設定を読み込み、デフォルト設定とマージします。
	 */
	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	/**
	 * 現在の設定をストレージへ保存します。
	 */
	async saveSettings() {
		await this.saveData(this.settings);
	}

	private get scratchpadPath(): string {
		return normalizePath(this.settings.scratchpadPath.trim() || DEFAULT_SETTINGS.scratchpadPath);
	}

	/** 保存先を切り替えて戻った場合も、同じパスで進行中の初期化を共有する。 */
	async initDefaultFiles(): Promise<InitializationResult> {
		if (!this.settings.autoCreateScratchpad) return;
		const path = this.scratchpadPath;
		const guidePath = path.slice(0, path.lastIndexOf("/") + 1) + GUIDE_FILENAME;
		const pending = this.initializing.get(path);
		const task = pending ?? this.ensureDefaultFiles(path, guidePath).finally(() => this.initializing.delete(path));
		if (!pending) this.initializing.set(path, task);

		const result = await task;
		if (pending && this.settings.autoCreateScratchpad && this.scratchpadPath === path) {
			// 書き込みが成功しても完了を待つ間に移動・置換されていれば、現在の配置先を確認し直す。
			const moved = result instanceof TFile && !this.isCurrentGuide(guidePath, result);
			if (moved || result === "guide-unconfirmed") return this.initDefaultFiles();
		}
		if (!(result instanceof TFile)) return result;
	}

	private isCurrentGuide(guidePath: string, guide: TFile): boolean {
		return guide.path === guidePath && this.app.vault.getAbstractFileByPath(guidePath) === guide;
	}

	private async ensureDefaultFiles(scratchPath: string, guidePath: string): Promise<GuideSyncResult> {
		const { vault } = this.app;
		if (!vault.getAbstractFileByPath(scratchPath)) {
			try {
				await vault.create(scratchPath, INITIAL_SCRATCHPAD_CONTENT);
				console.log(`JotLine: Created default scratchpad ${scratchPath}`);
			} catch (err) {
				console.error("JotLine: Failed to auto-create scratchpad", err);
			}
		}

		// 大文字と小文字を区別しないファイルシステムでもメモを保護する。
		if (guidePath.toLowerCase() === scratchPath.toLowerCase()) return;

		// 別メモの同期中にガイドが移動・置換されることがあるため、完了を待ってから現在の配置先を確認する。
		while (this.settings.autoCreateScratchpad && this.scratchpadPath === scratchPath) {
			const pending = this.syncingGuides.get(guidePath);
			if (pending) {
				await pending;
				continue;
			}

			const sync = this.syncScratchpadGuide(scratchPath, guidePath)
				.catch((err): InitializationResult => {
					// 自分の同期は再試行せず、メモを開く処理を続ける。
					console.error("JotLine: Failed to sync scratchpad guide", err);
					return "guide-unconfirmed";
				})
				.finally(() => this.syncingGuides.delete(guidePath));
			this.syncingGuides.set(guidePath, sync);
			return sync;
		}
		return "settings-changed";
	}

	private async syncScratchpadGuide(scratchPath: string, guidePath: string): Promise<GuideSyncResult> {
		const { vault } = this.app;
		const guide = vault.getAbstractFileByPath(guidePath);
		if (!guide) return vault.create(guidePath, JOTLINE_README_CONTENT);
		if (!(guide instanceof TFile) || guide === vault.getAbstractFileByPath(scratchPath)) return;
		const content = await vault.read(guide);

		// 読み取り中に設定が変わったり、ガイドが移動・置換されたりした場合は書き込まない。
		if (!this.settings.autoCreateScratchpad || this.scratchpadPath !== scratchPath) return "settings-changed";
		if (!this.isCurrentGuide(guidePath, guide)) return "guide-unconfirmed";
		if (content !== JOTLINE_README_CONTENT) await vault.modify(guide, JOTLINE_README_CONTENT);
		return guide;
	}

	/**
	 * スクラッチパッドのTFileを取得し、存在しなければ設定に応じて自動作成します。
	 */
	async getOrCreateScratchpadFile(): Promise<TFile | null> {
		for (;;) {
			const path = this.scratchpadPath;
			if (this.settings.autoCreateScratchpad) {
				const result = await this.initDefaultFiles();
				// 設定変更で中断した処理は、元のパスに戻っていてもやり直す。
				if (result === "settings-changed" || path !== this.scratchpadPath) continue;
			}

			const file = this.app.vault.getAbstractFileByPath(path);
			if (file instanceof TFile) return file;
			if (!this.settings.autoCreateScratchpad) {
				new Notice(`Scratchpad file "${path}" does not exist. Enable auto-create in settings.`);
				return null;
			}

			// 初期作成に失敗した場合は一度だけ再試行する。
			try {
				const newFile = await this.app.vault.create(path, INITIAL_SCRATCHPAD_CONTENT);
				if (path !== this.scratchpadPath) continue;
				new Notice(`Created scratchpad: ${path}`);
				return newFile;
			} catch (err) {
				if (path !== this.scratchpadPath) continue;
				console.error("Failed to create scratchpad file", err);
				new Notice(`Failed to create scratchpad file: ${path}`);
				return null;
			}
		}
	}

	/**
	 * スクラッチパッドを右サイドバー（または既存のタブ）で開きます。
	 */
	async openScratchpad() {
		const file = await this.getOrCreateScratchpadFile();
		if (!file) return;

		// 既に同一ファイルを開いているJotLineビューがあれば再利用
		let leaf: WorkspaceLeaf | null | undefined = this.app.workspace.getLeavesOfType(VIEW_TYPE_JOTLINE).find((l) => {
			const view = l.view as JotLineView;
			return view.file?.path === file.path;
		});

		if (!leaf) {
			// 右サイドバーに新しいリーフを確保
			leaf = this.app.workspace.getRightLeaf(false);
			if (leaf) {
				await leaf.setViewState({
					type: VIEW_TYPE_JOTLINE,
					active: true,
				});
			}
		}

		if (leaf) {
			this.app.workspace.revealLeaf(leaf);
			const view = leaf.view as JotLineView;
			await view.setFile(file);
		}
	}

	/**
	 * 任意のMarkdownファイルをJotLineビューとして開きます。
	 * 
	 * @param file 対象のTFile
	 * @param inSidebar true の場合は右サイドバー、false の場合はメインエディタ領域で開く
	 */
	async openFileAsJotLine(file: TFile, inSidebar = false) {
		let leaf: WorkspaceLeaf | null = null;

		if (inSidebar) {
			leaf = this.app.workspace.getRightLeaf(false);
		} else {
			// 現在のアクティブなペイン（または新しいタブ）を使用
			leaf = this.app.workspace.getLeaf(false);
		}

		if (leaf) {
			await leaf.setViewState({
				type: VIEW_TYPE_JOTLINE,
				active: true,
			});
			this.app.workspace.revealLeaf(leaf);
			const view = leaf.view as JotLineView;
			await view.setFile(file);
		}
	}
}


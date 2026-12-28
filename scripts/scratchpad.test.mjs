import { readFile } from "node:fs/promises";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TFile } from "obsidian";
import JotLinePlugin from "../src/main";

vi.mock("obsidian", () => ({
	Plugin: class {
		constructor(app) { this.app = app; }
		addSettingTab() {}
		registerView() {}
		addRibbonIcon() {}
		addCommand() {}
		registerEvent() {}
		registerDomEvent() {}
	},
	TFile: class {
		constructor(path, content) {
			this.path = path;
			this.content = content;
		}
	},
	Notice: class {},
	normalizePath: path => path.replace(/[\\/]+/g, "/").replace(/^\/|\/$/g, ""),
}));
vi.mock("../src/settings", () => ({ JotLineSettingTab: class {} }));
vi.mock("../src/ui/JotLineView", () => ({ JotLineView: class {}, VIEW_TYPE_JOTLINE: "jotline" }));

const scratchPath = "notes/capture.md";
const rootGuidePath = "_jotline.readme.md";
const notesGuidePath = "notes/_jotline.readme.md";
const initialScratch = "<!-- jotline:group -->\n";
const previousScratch = "<!-- card -->\n以前のメモ\n";
const editedGuide = "利用者が編集したガイド";
const distributedGuide = await readFile(new URL("../_jotline.readme.md", import.meta.url), "utf8");

function setup(initialFiles = [], settings = {}) {
	const files = new Map(initialFiles.map(file => [file.path, file]));
	const vault = {
		getAbstractFileByPath: path => files.get(path) ?? null,
		create: vi.fn(async (path, content) => {
			if (files.has(path)) throw new Error("ファイルが既に存在する");
			const file = new TFile(path, content);
			files.set(path, file);
			return file;
		}),
		read: vi.fn(async file => file.content),
		modify: vi.fn(async (file, content) => {
			file.content = content;
		}),
	};
	const setFile = vi.fn();
	const workspace = {
		onLayoutReady: vi.fn(),
		on: vi.fn(),
		getLeavesOfType: () => [],
		getRightLeaf: () => ({ view: { setFile }, setViewState: vi.fn() }),
		revealLeaf: vi.fn(),
	};
	const plugin = new JotLinePlugin({ vault, workspace });
	plugin.loadData = async () => settings;
	plugin.settings = { ...plugin.settings, ...settings };

	async function start() {
		vi.stubGlobal("document", {});
		await plugin.onload();
		for (const [callback] of workspace.onLayoutReady.mock.calls) {
			await callback();
		}
	}

	return { plugin, vault, files, start, setFile };
}

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe("スクラッチパッドと書式ガイド", () => {
	describe.each(["起動", "オープン"])("%s時の配置", (entryPoint) => {
		it.each([
			{ settings: {}, scratch: "_jotline.md", guide: rootGuidePath },
			{ settings: { scratchpadPath: scratchPath }, scratch: scratchPath, guide: notesGuidePath },
		])("$scratch と同じフォルダーに配布版のガイドを作る", async ({ settings, scratch, guide }) => {
			const { plugin, vault, files, start } = setup([], settings);

			if (entryPoint === "起動") {
				await start();
			} else {
				expect(await plugin.getOrCreateScratchpadFile()).toBe(files.get(scratch));
			}

			expect(vault.create.mock.calls).toEqual([
				[scratch, initialScratch],
				[guide, distributedGuide],
			]);
			expect(vault.modify).not.toHaveBeenCalled();
			expect(files.get(scratch).content).toBe(initialScratch);
			expect(files.get(guide).content).toBe(distributedGuide);
		});
	});

	it("起動時に旧版のガイドを上書きし、開いても一致した内容は再度書き込まない", async () => {
		const scratch = new TFile(scratchPath, previousScratch);
		const guide = new TFile(notesGuidePath, "旧版のガイド");
		const { plugin, vault, start, setFile } = setup([scratch, guide], { scratchpadPath: scratchPath });

		await start();
		expect(vault.modify.mock.calls).toEqual([[guide, distributedGuide]]);
		expect(guide.content).toBe(distributedGuide);

		await plugin.openScratchpad();
		expect(setFile.mock.calls).toEqual([[scratch]]);
		expect(vault.modify).toHaveBeenCalledTimes(1);
		expect(vault.create).not.toHaveBeenCalled();
		expect(scratch.content).toBe(previousScratch);
	});

	it("初期化中にメモを開いても同じガイドを二重に更新しない", async () => {
		const scratch = new TFile(scratchPath, previousScratch);
		const guide = new TFile(notesGuidePath, editedGuide);
		const { plugin, vault, setFile } = setup([scratch, guide], { scratchpadPath: scratchPath });

		await Promise.all([plugin.initDefaultFiles(), plugin.openScratchpad()]);

		expect(vault.read.mock.calls).toEqual([[guide]]);
		expect(vault.modify.mock.calls).toEqual([[guide, distributedGuide]]);
		expect(setFile.mock.calls).toEqual([[scratch]]);
	});

	it.each(["create", "modify", "read"])("ガイドの %s 中に同じフォルダーの別メモを開いても書き込みは1回に収まる", async operation => {
		const scratch = new TFile(scratchPath, previousScratch);
		const otherContent = "<!-- card -->\n別のメモ\n";
		const otherScratch = new TFile("notes/other.md", otherContent);
		const guide = new TFile(notesGuidePath, editedGuide);
		const existingGuide = operation !== "create";
		const entries = existingGuide ? [scratch, otherScratch, guide] : [scratch, otherScratch];
		const { plugin, vault, files, setFile } = setup(entries, { scratchpadPath: scratchPath });
		const started = Promise.withResolvers();
		const resume = Promise.withResolvers();
		const original = vault[operation].getMockImplementation();
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		vault[operation].mockImplementationOnce(async (...args) => {
			started.resolve();
			await resume.promise;
			return original(...args);
		});
		setFile.mockImplementation(() => {
			expect(files.get(notesGuidePath)?.content).toBe(distributedGuide);
		});

		const firstOpen = plugin.openScratchpad();
		await started.promise;
		plugin.settings.scratchpadPath = otherScratch.path;
		const secondOpen = plugin.openScratchpad();
		// 最初の操作を保留したまま、2回目のオープンが開始した非同期処理を進める。
		await new Promise(resolve => setImmediate(resolve));
		resume.resolve();
		await Promise.all([firstOpen, secondOpen]);

		expect(vault.create.mock.calls).toEqual(existingGuide ? [] : [[notesGuidePath, distributedGuide]]);
		expect(vault.modify.mock.calls).toEqual(existingGuide ? [[guide, distributedGuide]] : []);
		expect(error).not.toHaveBeenCalled();
		expect(files.get(notesGuidePath)?.content).toBe(distributedGuide);
		expect(setFile.mock.calls).toEqual([[otherScratch], [otherScratch]]);
		expect(scratch.content).toBe(previousScratch);
		expect(otherScratch.content).toBe(otherContent);
	});

	it.each([
		{ operation: "create", retry: "成功" },
		{ operation: "modify", retry: "成功" },
		{ operation: "read", retry: "成功" },
		{ operation: "modify", retry: "失敗" },
		{ operation: "read", retry: "無効化で中止" },
	])("起動時にガイドの $operation が失敗しても待機中の別メモを開く（再試行 $retry）", async ({ operation, retry }) => {
		const scratch = new TFile(scratchPath, previousScratch);
		const otherContent = "<!-- card -->\n別のメモ\n";
		const otherScratch = new TFile("notes/other.md", otherContent);
		const guide = new TFile(notesGuidePath, editedGuide);
		const entries = operation === "create" ? [scratch, otherScratch] : [scratch, otherScratch, guide];
		const { plugin, vault, files, setFile } = setup(entries, { scratchpadPath: scratchPath });
		const started = Promise.withResolvers();
		const resume = Promise.withResolvers();
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		vault[operation].mockImplementationOnce(async () => {
			started.resolve();
			await resume.promise;
			throw new Error("起動時のガイド同期に失敗");
		});
		if (retry === "失敗") {
			vault[operation].mockRejectedValueOnce(new Error("ガイド同期の再試行に失敗"));
		}
		setFile.mockImplementation(() => {
			expect(files.get(notesGuidePath)?.content).toBe(retry === "成功" ? distributedGuide : editedGuide);
		});

		const initialization = plugin.initDefaultFiles();
		await started.promise;
		plugin.settings.scratchpadPath = otherScratch.path;
		const opening = plugin.openScratchpad();
		await new Promise(resolve => setImmediate(resolve));
		expect(setFile).not.toHaveBeenCalled();
		if (retry === "無効化で中止") {
			plugin.settings.autoCreateScratchpad = false;
		}
		resume.resolve();
		await Promise.all([initialization, opening]);

		expect(setFile.mock.calls).toEqual([[otherScratch]]);
		expect(vault[operation]).toHaveBeenCalledTimes(retry === "無効化で中止" ? 1 : 2);
		expect(error).toHaveBeenCalledTimes(retry === "失敗" ? 2 : 1);
		expect(scratch.content).toBe(previousScratch);
		expect(otherScratch.content).toBe(otherContent);
	});

	it.each([
		{ description: "移動後に別メモを開く", moveBeforeOpen: true },
		{ description: "別メモを開いてから移動する", moveBeforeOpen: false },
		{ description: "移動後に同じメモを開く", moveBeforeOpen: true, sameNote: true },
		{ description: "同じメモを開いてから移動する", moveBeforeOpen: false, sameNote: true },
		{ description: "移動で読み取りが失敗し同じメモを開く", moveBeforeOpen: true, sameNote: true, readFails: true },
		{ description: "移動後の元の場所に同梱版がある", moveBeforeOpen: true, replacement: true },
	])("起動時の読み取り中に移動したガイドを初回表示までに配置する（$description）", async ({ moveBeforeOpen, replacement, sameNote, readFails }) => {
		const scratch = new TFile(scratchPath, previousScratch);
		const otherContent = "<!-- card -->\n別のメモ\n";
		const otherScratch = new TFile("notes/other.md", otherContent);
		const guide = new TFile(notesGuidePath, distributedGuide);
		const movedPath = "notes/backup.md";
		const target = sameNote ? scratch : otherScratch;
		const { plugin, vault, files, start, setFile } = setup([scratch, otherScratch, guide], {
			scratchpadPath: scratchPath,
		});
		const error = vi.spyOn(console, "error").mockImplementation(() => {});
		const started = Promise.withResolvers();
		const resume = Promise.withResolvers();
		vault.read.mockImplementationOnce(async file => {
			const content = file.content;
			started.resolve();
			await resume.promise;
			if (readFails) throw new Error("移動前のパスから読み取れない");
			return content;
		});
		const replacementGuide = new TFile(notesGuidePath, distributedGuide);
		function moveGuide() {
			files.delete(notesGuidePath);
			guide.path = movedPath;
			files.set(movedPath, guide);
			if (replacement) files.set(notesGuidePath, replacementGuide);
		}
		setFile.mockImplementation(() => {
			expect(files.get(notesGuidePath)?.content).toBe(distributedGuide);
		});

		const initialization = start();
		await started.promise;
		if (moveBeforeOpen) moveGuide();
		plugin.settings.scratchpadPath = target.path;
		const opening = plugin.openScratchpad();
		// 起動時の読み取りを保留したまま、メモのオープン処理を進める。
		await new Promise(resolve => setImmediate(resolve));
		expect(setFile).not.toHaveBeenCalled();
		if (!moveBeforeOpen) moveGuide();
		resume.resolve();
		await Promise.all([initialization, opening]);

		const expectedCreates = replacement ? [] : [[notesGuidePath, distributedGuide]];
		expect(error).toHaveBeenCalledTimes(readFails ? 1 : 0);
		expect(setFile.mock.calls).toEqual([[target]]);
		expect(vault.create.mock.calls).toEqual(expectedCreates);
		expect(vault.modify).not.toHaveBeenCalled();
		if (replacement) expect(files.get(notesGuidePath)).toBe(replacementGuide);

		await plugin.openScratchpad();

		expect(setFile.mock.calls).toEqual([[target], [target]]);
		expect(vault.create.mock.calls).toEqual(expectedCreates);
		expect(vault.modify).not.toHaveBeenCalled();
		expect(files.get(movedPath)).toBe(guide);
		expect(guide.content).toBe(distributedGuide);
		expect(scratch.content).toBe(previousScratch);
		expect(otherScratch.content).toBe(otherContent);
	});

	it.each(["create", "modify"])("ガイドの %s が反映されてから完了を待つ間に移動した場合も、同じメモの初回表示までに再配置する", async operation => {
		const scratch = new TFile(scratchPath, previousScratch);
		const entries = operation === "create" ? [scratch] : [scratch, new TFile(notesGuidePath, editedGuide)];
		const { plugin, vault, files, start, setFile } = setup(entries, { scratchpadPath: scratchPath });
		const written = Promise.withResolvers();
		const resume = Promise.withResolvers();
		const write = vault[operation].getMockImplementation();
		vault[operation].mockImplementationOnce(async (...args) => {
			const result = await write(...args);
			written.resolve();
			await resume.promise;
			return result;
		});

		const initialization = start();
		await written.promise;
		const moved = files.get(notesGuidePath);
		files.delete(notesGuidePath);
		moved.path = "notes/backup.md";
		files.set(moved.path, moved);
		setFile.mockImplementation(() => expect(files.get(notesGuidePath)?.content).toBe(distributedGuide));
		const opening = plugin.openScratchpad();
		resume.resolve();
		await Promise.all([initialization, opening]);

		expect(setFile.mock.calls).toEqual([[scratch]]);
		expect(files.get(moved.path)).toBe(moved);
		expect(moved.content).toBe(distributedGuide);
		expect(files.get(notesGuidePath)).not.toBe(moved);
		expect(vault.create).toHaveBeenCalledTimes(operation === "create" ? 2 : 1);
		expect(vault.modify).toHaveBeenCalledTimes(operation === "modify" ? 1 : 0);
		expect(scratch.content).toBe(previousScratch);
	});

	it.each(["自動作成を無効化", "保存先を変更", "ガイドを移動", "ガイドを置換"])(
		"読み取り中に%sした場合は古い対象に書き込まない", async (change) => {
			const scratch = new TFile(scratchPath, previousScratch);
			const guide = new TFile(notesGuidePath, editedGuide);
			const { plugin, vault, files } = setup([scratch, guide], { scratchpadPath: scratchPath });
			vault.read.mockImplementationOnce(async file => {
				switch (change) {
					case "自動作成を無効化":
						plugin.settings.autoCreateScratchpad = false;
						break;
					case "保存先を変更":
						plugin.settings.scratchpadPath = notesGuidePath;
						break;
					case "ガイドを移動":
						files.delete(notesGuidePath);
						file.path = "notes/backup.md";
						files.set(file.path, file);
						break;
					case "ガイドを置換":
						files.set(notesGuidePath, new TFile(notesGuidePath, "別のファイル"));
						break;
				}
				return file.content;
			});

			await plugin.initDefaultFiles();

			expect(vault.read.mock.calls).toEqual([[guide]]);
			expect(vault.modify).not.toHaveBeenCalled();
			expect(vault.create).not.toHaveBeenCalled();
			expect(guide.content).toBe(editedGuide);
		},
	);

	it.each([
		{ description: "既存のメモと旧版のガイドがある場合", existing: true },
		{ description: "メモとガイドが未作成の場合", existing: false },
	])("開く途中で保存先を変更したら変更先のガイドを同期する（$description）", async ({ existing }) => {
		const oldScratch = new TFile(scratchPath, previousScratch);
		const oldGuide = new TFile(notesGuidePath, editedGuide);
		const currentScratch = new TFile("_jotline.md", previousScratch);
		const currentGuide = new TFile(rootGuidePath, "旧版のガイド");
		const initialFiles = existing ? [oldScratch, oldGuide, currentScratch, currentGuide] : [oldScratch, oldGuide];
		const { plugin, vault, files, setFile } = setup(initialFiles, { scratchpadPath: scratchPath });
		vault.read.mockImplementationOnce(async file => {
			plugin.settings.scratchpadPath = currentScratch.path;
			return file.content;
		});

		await plugin.openScratchpad();

		expect(setFile.mock.calls).toEqual([[files.get(currentScratch.path)]]);
		expect(files.get(currentScratch.path).content).toBe(existing ? previousScratch : initialScratch);
		expect(files.get(rootGuidePath)?.content).toBe(distributedGuide);
		expect(oldScratch.content).toBe(previousScratch);
		expect(oldGuide.content).toBe(editedGuide);
		expect(vault.modify.mock.calls).toEqual(existing ? [[currentGuide, distributedGuide]] : []);
		expect(vault.create.mock.calls).toEqual(existing ? [] : [
			[currentScratch.path, initialScratch],
			[rootGuidePath, distributedGuide],
		]);
	});

	it("初期化中に別の保存先を経由して元の保存先を開いてもガイドの更新は1回に収まる", async () => {
		const scratch = new TFile(scratchPath, previousScratch);
		const guide = new TFile(notesGuidePath, editedGuide);
		const otherScratch = new TFile("_jotline.md", previousScratch);
		const otherGuide = new TFile(rootGuidePath, distributedGuide);
		const { plugin, vault, setFile } = setup([scratch, guide, otherScratch, otherGuide], { scratchpadPath: scratchPath });
		let signalReadStarted;
		const readStarted = new Promise(resolve => { signalReadStarted = resolve; });
		let releaseRead;
		const readPending = new Promise(resolve => { releaseRead = resolve; });
		vault.read.mockImplementation(async file => {
			const content = file.content;
			if (file === guide) {
				signalReadStarted();
				await readPending;
			}
			return content;
		});

		const firstInitialization = plugin.initDefaultFiles();
		await readStarted;
		plugin.settings.scratchpadPath = otherScratch.path;
		await plugin.initDefaultFiles();
		plugin.settings.scratchpadPath = scratch.path;
		const open = plugin.openScratchpad();
		releaseRead();
		await Promise.all([firstInitialization, open]);

		expect(setFile.mock.calls).toEqual([[scratch]]);
		expect(vault.read.mock.calls).toEqual([[guide], [otherGuide]]);
		expect(vault.modify.mock.calls).toEqual([[guide, distributedGuide]]);
	});

	it.each(["成功", "失敗"])("メモ作成の再試行中に保存先が変われば、再試行の%sにかかわらず変更先を開く", async outcome => {
		const scratch = new TFile(scratchPath, previousScratch);
		const guide = new TFile(notesGuidePath, editedGuide);
		const { plugin, vault, setFile } = setup([new TFile(rootGuidePath, distributedGuide), scratch, guide]);
		const create = vault.create.getMockImplementation();
		vi.spyOn(console, "error").mockImplementation(() => {});
		vault.create.mockRejectedValueOnce(new Error("初回作成の失敗"))
			.mockImplementationOnce(async (path, content) => {
				plugin.settings.scratchpadPath = scratchPath;
				if (outcome === "失敗") throw new Error("再試行の失敗");
				return create(path, content);
			});

		await plugin.openScratchpad();

		expect(vault.create).toHaveBeenCalledTimes(2);
		expect(setFile.mock.calls).toEqual([[scratch]]);
		expect(vault.modify.mock.calls).toEqual([[guide, distributedGuide]]);
		expect(scratch.content).toBe(previousScratch);
	});

	it.each([
		{ description: "旧版", content: "旧版のガイド", writes: 1 },
		{ description: "利用者の追記あり", content: distributedGuide + "\n利用者の追記\n", writes: 1 },
		{ description: "配布版と同一", content: distributedGuide, writes: 0 },
	])("$description のガイドを確認し、差があるときだけ全文を置き換える", async ({ content, writes }) => {
		const scratch = new TFile(scratchPath, previousScratch);
		const guide = new TFile(notesGuidePath, content);
		const { plugin, vault, setFile } = setup([scratch, guide], { scratchpadPath: scratchPath });

		await plugin.openScratchpad();
		await plugin.openScratchpad();

		expect(setFile.mock.calls).toEqual([[scratch], [scratch]]);
		expect(vault.read.mock.calls).toEqual([[guide], [guide]]);
		expect(vault.create).not.toHaveBeenCalled();
		expect(vault.modify.mock.calls).toEqual(writes ? [[guide, distributedGuide]] : []);
		expect(guide.content).toBe(distributedGuide);
		expect(scratch.content).toBe(previousScratch);
	});

	it.each([
		{ description: "ガイドなし", guides: [] },
		{ description: "編集済みガイドあり", guides: [new TFile(notesGuidePath, editedGuide)] },
	])("自動作成が無効なら $description でも起動時とオープン時に書き込まない", async ({ guides }) => {
		const scratch = new TFile(scratchPath, previousScratch);
		const { plugin, vault, files, start, setFile } = setup([scratch, ...guides], {
			autoCreateScratchpad: false,
			scratchpadPath: scratchPath,
		});

		await start();
		await plugin.openScratchpad();

		expect(setFile.mock.calls).toEqual([[scratch]]);
		expect(vault.create).not.toHaveBeenCalled();
		expect(vault.modify).not.toHaveBeenCalled();
		expect(files.get(notesGuidePath)?.content).toBe(guides.length ? editedGuide : undefined);
		expect(scratch.content).toBe(previousScratch);
	});

	it.each([notesGuidePath, " /notes\\\\_jotline.readme.md/ "])(
		"ガイドと同じパス（%s）の既存メモを保護する", async (configuredPath) => {
			const scratch = new TFile(notesGuidePath, previousScratch);
			const { plugin, vault, start, setFile } = setup([scratch], { scratchpadPath: configuredPath });

			await start();
			await plugin.openScratchpad();

			expect(setFile.mock.calls).toEqual([[scratch]]);
			expect(vault.read).not.toHaveBeenCalled();
			expect(vault.create).not.toHaveBeenCalled();
			expect(vault.modify).not.toHaveBeenCalled();
			expect(scratch.content).toBe(previousScratch);
		},
	);

	it("ガイドと同じパスのメモを初めて作成するときはメモの初期本文を使う", async () => {
		const { plugin, vault, files } = setup([], { scratchpadPath: " /notes//_jotline.readme.md/ " });

		const scratch = await plugin.getOrCreateScratchpadFile();

		expect(scratch).toBe(files.get(notesGuidePath));
		expect(scratch.content).toBe(initialScratch);
		expect(vault.create.mock.calls).toEqual([[notesGuidePath, initialScratch]]);
		expect(vault.modify).not.toHaveBeenCalled();
	});

	it("ガイドと大文字・小文字だけが違うファイル名でもメモを保護する", async () => {
		const scratch = new TFile("notes/_JotLine.readme.md", previousScratch);
		const { plugin, vault } = setup([scratch], { scratchpadPath: scratch.path });

		expect(await plugin.getOrCreateScratchpadFile()).toBe(scratch);
		expect(vault.create).not.toHaveBeenCalled();
		expect(vault.modify).not.toHaveBeenCalled();
		expect(scratch.content).toBe(previousScratch);
	});

	it("保存先の変更後は旧配置のガイドを保護し、現在の配置だけを同期する", async () => {
		const oldGuide = new TFile(rootGuidePath, distributedGuide);
		const currentGuide = new TFile(notesGuidePath, "旧版のガイド");
		const scratch = new TFile(scratchPath, previousScratch);
		const { plugin, vault, start, setFile } = setup([
			new TFile("_jotline.md", previousScratch),
			oldGuide,
			currentGuide,
			scratch,
		]);

		await start();
		oldGuide.content = editedGuide;
		plugin.settings.scratchpadPath = scratchPath;
		await plugin.openScratchpad();

		expect(setFile.mock.calls).toEqual([[scratch]]);
		expect(vault.create).not.toHaveBeenCalled();
		expect(vault.modify.mock.calls).toEqual([[currentGuide, distributedGuide]]);
		expect(currentGuide.content).toBe(distributedGuide);
		expect(oldGuide.content).toBe(editedGuide);
		expect(scratch.content).toBe(previousScratch);
	});

	it.each([
		{ operation: "create", existingGuide: false },
		{ operation: "read", existingGuide: true },
		{ operation: "modify", existingGuide: true },
	])("ガイドの $operation に失敗しても既存のメモを開く", async ({ operation, existingGuide }) => {
		const scratch = new TFile(scratchPath, previousScratch);
		const guide = new TFile(notesGuidePath, editedGuide);
		const entries = existingGuide ? [scratch, guide] : [scratch];
		const { plugin, vault, files, setFile } = setup(entries, { scratchpadPath: scratchPath });
		vault[operation].mockRejectedValueOnce(new Error("ガイドへのアクセス失敗"));
		vi.spyOn(console, "error").mockImplementation(() => {});

		await plugin.openScratchpad();

		expect(setFile.mock.calls).toEqual([[scratch]]);
		expect(vault[operation].mock.calls).toEqual([
			{
				create: [notesGuidePath, distributedGuide],
				read: [guide],
				modify: [guide, distributedGuide],
			}[operation],
		]);
		expect(files.get(notesGuidePath)?.content).toBe(existingGuide ? editedGuide : undefined);
		expect(scratch.content).toBe(previousScratch);
	});

	it("ガイドと同名のフォルダーがあっても既存のメモを開く", async () => {
		const scratch = new TFile(scratchPath, previousScratch);
		const folder = { path: notesGuidePath, children: [] };
		const { plugin, vault, files, setFile } = setup([scratch, folder], { scratchpadPath: scratchPath });

		await plugin.openScratchpad();

		expect(setFile.mock.calls).toEqual([[scratch]]);
		expect(vault.create).not.toHaveBeenCalled();
		expect(vault.read).not.toHaveBeenCalled();
		expect(vault.modify).not.toHaveBeenCalled();
		expect(files.get(notesGuidePath)).toBe(folder);
		expect(scratch.content).toBe(previousScratch);
	});

	it("メモの初回作成に失敗しても、再試行で同じ初期本文を使う", async () => {
		const guide = new TFile(notesGuidePath, distributedGuide);
		const { plugin, vault, files } = setup([guide], { scratchpadPath: scratchPath });
		vault.create.mockRejectedValueOnce(new Error("メモの初回書き込み失敗"));
		vi.spyOn(console, "error").mockImplementation(() => {});

		const scratch = await plugin.getOrCreateScratchpadFile();

		expect(vault.create.mock.calls).toEqual([
			[scratchPath, initialScratch],
			[scratchPath, initialScratch],
		]);
		expect(scratch).toBe(files.get(scratchPath));
		expect(scratch.content).toBe(initialScratch);
	});
});

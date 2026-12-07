import { readFile } from "node:fs/promises";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TFile } from "obsidian";
import JotLinePlugin from "../src/main";

vi.mock("obsidian", () => ({
	Plugin: class {
		constructor(app) { this.app = app; }
	},
	TFile: class {
		constructor(path, content) {
			this.path = path;
			this.content = content;
		}
	},
	Notice: class {},
}));
vi.mock("../src/settings", () => ({ JotLineSettingTab: class {} }));
vi.mock("../src/ui/JotLineView", () => ({ JotLineView: class {}, VIEW_TYPE_JOTLINE: "jotline" }));

const scratchPath = "notes/scratch.md";
const guidePath = "_jotline.readme.md";

function setup(initialFiles = []) {
	const files = new Map(initialFiles.map(file => [file.path, file]));
	const vault = {
		getAbstractFileByPath: path => files.get(path) ?? null,
		create: vi.fn(async (path, content) => {
			if (files.has(path)) throw new Error(`ファイルが既に存在する: ${path}`);
			const file = new TFile(path, content);
			files.set(path, file);
			return file;
		}),
	};
	const plugin = new JotLinePlugin({ vault });
	plugin.settings = { ...plugin.settings, autoCreateScratchpad: true, scratchpadPath: scratchPath };
	return { plugin, vault, files };
}

afterEach(() => vi.restoreAllMocks());

describe("スクラッチパッドの初期作成", () => {
	it("設定先に未分類の宣言行を作り、配布版と同じガイドを書き込む", async () => {
		const { plugin, files } = setup();
		await plugin.initDefaultFiles();

		expect(files.get(scratchPath).content).toBe("<!-- jotline:group -->\n");
		const guide = await readFile(new URL("../_jotline.readme.md", import.meta.url), "utf8");
		expect(files.get(guidePath).content).toBe(guide);
	});

	it("初回作成に失敗しても、開く際の再試行で同じ宣言行を使う", async () => {
		const { plugin, vault, files } = setup([new TFile(guidePath, "ガイド")]);
		vault.create.mockRejectedValueOnce(new Error("初回書き込み失敗"));
		vi.spyOn(console, "error").mockImplementation(() => {});

		const file = await plugin.getOrCreateScratchpadFile();

		expect(vault.create.mock.calls).toEqual([
			[scratchPath, "<!-- jotline:group -->\n"],
			[scratchPath, "<!-- jotline:group -->\n"],
		]);
		expect(file).toBe(files.get(scratchPath));
		expect(file.content).toBe("<!-- jotline:group -->\n");
	});

	it("既存の旧書式ノートとガイドをそのまま開く", async () => {
		const scratch = new TFile(scratchPath, "<!-- card -->\n以前のメモ\n");
		const guide = new TFile(guidePath, "利用者が編集したガイド");
		const { plugin, vault } = setup([scratch, guide]);

		await plugin.initDefaultFiles();
		expect(await plugin.getOrCreateScratchpadFile()).toBe(scratch);
		expect(vault.create).not.toHaveBeenCalled();
		expect(scratch.content).toBe("<!-- card -->\n以前のメモ\n");
		expect(guide.content).toBe("利用者が編集したガイド");
	});
});

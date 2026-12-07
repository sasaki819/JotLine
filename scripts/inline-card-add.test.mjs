import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { build } from "esbuild";
import sveltePlugin from "esbuild-svelte";
import sveltePreprocess from "svelte-preprocess";
import { JSDOM } from "jsdom";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const INITIAL_DOC = `<!-- jotline:group -->
<!-- jotline:card -->
U1

<!-- jotline:card -->
U2

<!-- jotline:group name=Alpha -->
<!-- jotline:card -->
A1

<!-- jotline:card -->
A2

<!-- jotline:group name=Empty -->

<!-- jotline:group name=Beta -->
<!-- jotline:card -->
B1
`;

describe("Inline card add (group header +, card action +, context menu, reply removal)", () => {
	let directory, dom, App, JotStore, parseJotDocument, tick, get, menuState, component, vault, store, appMock;

	beforeAll(async () => {
		directory = await mkdtemp(join(tmpdir(), "jotline-inline-add-test-"));
		const output = join(directory, "app.cjs");
		await build({
			stdin: {
				contents:
					'export {default as App} from "./src/ui/App.svelte"; export {JotStore} from "./src/store.ts"; export {parseJotDocument} from "./src/parser.ts"; export {tick} from "svelte"; export {get} from "svelte/store"; export {__menuTestState as menuState} from "obsidian";',
				resolveDir: fileURLToPath(new URL("../", import.meta.url)),
				loader: "ts",
			},
			bundle: true,
			platform: "browser",
			format: "cjs",
			outfile: output,
			mainFields: ["svelte", "browser", "module", "main"],
			logLevel: "silent",
			plugins: [
				{
					name: "obsidian-test",
					setup(builder) {
						builder.onResolve({ filter: /^obsidian$/ }, () => ({ path: "obsidian", namespace: "mock" }));
						builder.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
							contents: `
export class Notice {}
export class Component {
	load() {}
	unload() {}
}
export const Platform = { isMacOS: false };
export const MarkdownRenderer = {
	async render(_app, markdown, el) {
		el.textContent = markdown;
	},
};
export function setIcon(el, name) {
	el.dataset.icon = name;
}
export const __menuTestState = {
	instances: [],
	reset() {
		this.instances = [];
	},
};
class MockMenuItem {
	constructor() {
		this.title = "";
		this.icon = null;
		this.clickHandler = null;
		this.submenu = null;
		this.setSubmenu = () => {
			const sub = new Menu();
			this.submenu = sub;
			return sub;
		};
	}
	setTitle(title) { this.title = title; return this; }
	setIcon(icon) { this.icon = icon; return this; }
	onClick(cb) { this.clickHandler = cb; return this; }
	async triggerClick(evt = {}) {
		if (this.clickHandler) await this.clickHandler(evt);
	}
}
export class Menu {
	constructor() {
		this.entries = [];
		__menuTestState.instances.push(this);
	}
	addItem(cb) {
		const item = new MockMenuItem();
		this.entries.push({ kind: "item", item });
		cb(item);
		return this;
	}
	addSeparator() {
		this.entries.push({ kind: "separator" });
		return this;
	}
	hide() { return this; }
	showAtMouseEvent() { return this; }
}
`,
							loader: "js",
						}));
					},
				},
				sveltePlugin({ preprocess: sveltePreprocess() }),
			],
		});

		dom = new JSDOM("<!doctype html><html><body><div id='root'></div></body></html>");
		dom.window.HTMLElement.prototype.empty = function () {
			this.innerHTML = "";
		};
		for (const key of [
			"window",
			"document",
			"navigator",
			"Node",
			"Element",
			"HTMLElement",
			"HTMLTextAreaElement",
			"HTMLInputElement",
			"MouseEvent",
			"KeyboardEvent",
			"Event",
			"CustomEvent",
		]) {
			vi.stubGlobal(key, dom.window[key]);
		}

		const require = createRequire(import.meta.url);
		({ App, JotStore, parseJotDocument, tick, get, menuState } = require(output));
	});

	afterAll(async () => {
		dom?.window.close();
		vi.unstubAllGlobals();
		await rm(directory, { recursive: true, force: true });
	});

	beforeEach(async () => {
		menuState.reset();
		dom.window.moment = { locale: () => "ja" };
		let content = INITIAL_DOC;
		vault = {
			read: vi.fn(async () => content),
			modify: vi.fn(async (_file, next) => {
				content = next;
			}),
			on: vi.fn(() => ({})),
			offref: vi.fn(),
			getFiles: vi.fn(() => []),
			getContent: () => content,
			getMarkdownFiles: () => [{ basename: "ProjectPlan" }, { basename: "DailyLog" }],
		};
		appMock = { vault, workspace: { getLeaf: () => ({ openFile: vi.fn() }) } };
		store = new JotStore(appMock, { path: "_jotline.md", basename: "_jotline" });
		await store.init();

		const target = document.getElementById("root");
		target.innerHTML = "";
		component = new App({ target, props: { store, app: appMock } });
		await tick();
	});

	afterEach(() => {
		component?.$destroy();
		component = null;
		store?.destroy();
	});

	const shapeOf = (doc) => doc.groups.map((g) => ({ name: g.name, cards: g.cards.map((c) => c.content) }));
	const flush = async () => {
		await new Promise((r) => setTimeout(r, 0));
		await tick();
	};
	const findGroupEl = (name) =>
		Array.from(document.querySelectorAll(".jotline-group")).find(
			(el) => el.getAttribute("aria-label") === `Thread: ${name}`
		);
	const findCardEl = (text) =>
		Array.from(document.querySelectorAll(".jotline-card")).find((el) =>
			el.querySelector(".jotline-card-content")?.textContent?.trim() === text
		);
	const setComposerValue = async (textarea, value) => {
		textarea.value = value;
		textarea.selectionStart = value.length;
		textarea.selectionEnd = value.length;
		textarea.dispatchEvent(new Event("input", { bubbles: true }));
		await tick();
	};

	it("adds a card to the tail of an expanded, collapsed, or empty named group via header + button and matches reload", async () => {
		// 1. Expanded group Alpha
		const alphaEl = findGroupEl("Alpha");
		const alphaPlus = alphaEl.querySelector(".jotline-group-actions button[data-icon='plus']");
		expect(alphaPlus).not.toBeNull();
		alphaPlus.click();
		await tick();

		const composer = alphaEl.querySelector(".jotline-inline-add-container");
		expect(composer).not.toBeNull();
		const textarea = composer.querySelector("textarea");
		expect(document.activeElement).toBe(textarea);

		await setComposerValue(textarea, "A3");
		textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
		await flush();

		expect(document.querySelectorAll(".jotline-inline-add-container")).toHaveLength(0);
		expect(shapeOf(get(store.doc))).toEqual([
			{ name: "", cards: ["U1", "U2"] },
			{ name: "Alpha", cards: ["A1", "A2", "A3"] },
			{ name: "Empty", cards: [] },
			{ name: "Beta", cards: ["B1"] },
		]);
		expect(shapeOf(parseJotDocument(vault.getContent()))).toEqual(shapeOf(get(store.doc)));

		// 2. Collapsed group Beta -> clicking + auto-expands and opens composer
		const betaEl = findGroupEl("Beta");
		betaEl.querySelector(".jotline-collapse-toggle").click();
		await tick();
		expect(betaEl.classList.contains("is-collapsed")).toBe(true);

		betaEl.querySelector(".jotline-group-actions button[data-icon='plus']").click();
		await tick();
		expect(betaEl.classList.contains("is-collapsed")).toBe(false);
		const betaTextarea = betaEl.querySelector(".jotline-inline-add-textarea");
		expect(betaTextarea).not.toBeNull();
		await setComposerValue(betaTextarea, "B2");
		betaEl.querySelector(".jotline-inline-add-actions button.mod-cta").click();
		await flush();

		expect(get(store.doc).groups.find((g) => g.name === "Beta").cards.map((c) => c.content)).toEqual(["B1", "B2"]);

		// 3. Empty named group Empty
		const emptyEl = findGroupEl("Empty");
		emptyEl.querySelector(".jotline-group-actions button[data-icon='plus']").click();
		await tick();
		const emptyTextarea = emptyEl.querySelector(".jotline-inline-add-textarea");
		expect(emptyTextarea).not.toBeNull();
		await setComposerValue(emptyTextarea, "E1");
		emptyTextarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
		await flush();

		expect(get(store.doc).groups.find((g) => g.name === "Empty").cards.map((c) => c.content)).toEqual(["E1"]);
		expect(shapeOf(parseJotDocument(vault.getContent()))).toEqual(shapeOf(get(store.doc)));
	});

	it("adds a card directly below a named or unclassified card via card + button without threadifying, and has no reply button", async () => {
		// Reply UI is completely removed
		expect(document.querySelector(".jotline-reply-container")).toBeNull();
		const allButtonTexts = Array.from(document.querySelectorAll(".jotline-card-actions button")).map((b) =>
			b.textContent?.trim()
		);
		expect(allButtonTexts).not.toContain("💬");

		// 1. Named card A1 -> insert between A1 and A2
		const a1Card = findCardEl("A1");
		a1Card.querySelector(".jotline-card-actions button[data-icon='plus']").click();
		await tick();

		const composer1 = document.querySelector(".jotline-inline-add-container");
		expect(composer1).not.toBeNull();
		// Composer must be a sibling outside .jotline-card-wrapper so D&D card height is unaffected
		expect(composer1.closest(".jotline-card-wrapper")).toBeNull();
		expect(a1Card.closest(".jotline-card-wrapper").nextElementSibling).toBe(composer1);

		await setComposerValue(composer1.querySelector("textarea"), "A1-below");
		composer1.querySelector("textarea").dispatchEvent(
			new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })
		);
		await flush();

		// 2. Unclassified card U1 -> insert between U1 and U2, remaining unclassified (no thread creation)
		const u1Card = findCardEl("U1");
		u1Card.querySelector(".jotline-card-actions button[data-icon='plus']").click();
		await tick();
		const composer2 = document.querySelector(".jotline-inline-add-container");
		await setComposerValue(composer2.querySelector("textarea"), "U1-below");
		composer2.querySelector("textarea").dispatchEvent(
			new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })
		);
		await flush();

		expect(shapeOf(get(store.doc))).toEqual([
			{ name: "", cards: ["U1", "U1-below", "U2"] },
			{ name: "Alpha", cards: ["A1", "A1-below", "A2"] },
			{ name: "Empty", cards: [] },
			{ name: "Beta", cards: ["B1"] },
		]);
		expect(shapeOf(parseJotDocument(vault.getContent()))).toEqual(shapeOf(get(store.doc)));
	});

	it("exposes 'Add card below' only in single-card context menu and clears selection when opened", async () => {
		// Single card context menu
		const a1Card = findCardEl("A1");
		a1Card.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
		await tick();

		const singleMenu = menuState.instances[0];
		const addBelowItem = singleMenu.entries
			.filter((e) => e.kind === "item")
			.map((e) => e.item)
			.find((item) => item.icon === "plus" && item.title === "下にカードを追加");
		expect(addBelowItem).toBeDefined();

		await addBelowItem.triggerClick();
		await tick();

		expect(document.querySelectorAll(".jotline-card.is-selected")).toHaveLength(0);
		const textarea = document.querySelector(".jotline-inline-add-textarea");
		expect(textarea).not.toBeNull();
		await setComposerValue(textarea, "FromMenu");
		textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
		await flush();

		expect(get(store.doc).groups.find((g) => g.name === "Alpha").cards.map((c) => c.content)).toEqual([
			"A1",
			"FromMenu",
			"A2",
		]);

		// Multi-card context menu should NOT expose Add card below
		const u1Card = findCardEl("U1");
		const u2Card = findCardEl("U2");
		u1Card.dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
		u2Card.dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
		await tick();

		menuState.reset();
		u1Card.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true }));
		await tick();
		const multiMenu = menuState.instances[0];
		const multiPlusItem = multiMenu.entries
			.filter((e) => e.kind === "item")
			.map((e) => e.item)
			.find((item) => item.icon === "plus");
		expect(multiPlusItem).toBeUndefined();
	});

	it("handles Shift+Enter, IME composing, [[ link suggest, and Escape priority without clearing card selection", async () => {
		// Select U2 first to verify Escape in composer does not clear selection
		const u2Card = findCardEl("U2");
		u2Card.dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
		await tick();
		expect(document.querySelectorAll(".jotline-card.is-selected")).toHaveLength(1);

		const alphaEl = findGroupEl("Alpha");
		alphaEl.querySelector(".jotline-group-actions button[data-icon='plus']").click();
		await tick();

		const textarea = alphaEl.querySelector(".jotline-inline-add-textarea");

		// Shift+Enter does not submit
		await setComposerValue(textarea, "Line 1\nLine 2");
		textarea.dispatchEvent(
			new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true, cancelable: true })
		);
		await flush();
		expect(document.querySelectorAll(".jotline-inline-add-container")).toHaveLength(1);

		// IME composing Enter does not submit
		textarea.dispatchEvent(
			new KeyboardEvent("keydown", { key: "Enter", isComposing: true, bubbles: true, cancelable: true })
		);
		await flush();
		expect(document.querySelectorAll(".jotline-inline-add-container")).toHaveLength(1);

		// [[ triggers LinkSuggest; Escape closes suggest first, second Escape closes composer without clearing selection
		await setComposerValue(textarea, "See [[Pro");
		expect(alphaEl.querySelector(".jotline-suggest-container")).not.toBeNull();

		// Enter completes link instead of submitting
		textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
		await flush();
		expect(textarea.value).toBe("See [[ProjectPlan]]");
		expect(document.querySelectorAll(".jotline-inline-add-container")).toHaveLength(1);

		// Re-open suggest and test Escape two-stage behavior
		await setComposerValue(textarea, "See [[Dai");
		expect(alphaEl.querySelector(".jotline-suggest-container")).not.toBeNull();

		textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
		await tick();
		expect(alphaEl.querySelector(".jotline-suggest-container")).toBeNull();
		expect(document.querySelectorAll(".jotline-inline-add-container")).toHaveLength(1);
		expect(document.querySelectorAll(".jotline-card.is-selected")).toHaveLength(1);

		textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
		await tick();
		expect(document.querySelectorAll(".jotline-inline-add-container")).toHaveLength(0);
		// Selection remains intact
		expect(document.querySelectorAll(".jotline-card.is-selected")).toHaveLength(1);
	});

	it("enforces single open composer and auto-closes on toggle, collapse, dissolve, delete, and undo", async () => {
		const alphaEl = findGroupEl("Alpha");
		const betaEl = findGroupEl("Beta");

		// Open Alpha group-end
		alphaEl.querySelector(".jotline-group-actions button[data-icon='plus']").click();
		await tick();
		expect(document.querySelectorAll(".jotline-inline-add-container")).toHaveLength(1);

		// Switch to Beta group-end (max 1 open)
		betaEl.querySelector(".jotline-group-actions button[data-icon='plus']").click();
		await tick();
		expect(document.querySelectorAll(".jotline-inline-add-container")).toHaveLength(1);
		expect(betaEl.querySelector(".jotline-inline-add-container")).not.toBeNull();

		// Toggle Beta off
		betaEl.querySelector(".jotline-group-actions button[data-icon='plus']").click();
		await tick();
		expect(document.querySelectorAll(".jotline-inline-add-container")).toHaveLength(0);

		// Collapsing group closes its open composer
		alphaEl.querySelector(".jotline-group-actions button[data-icon='plus']").click();
		await tick();
		expect(alphaEl.querySelector(".jotline-inline-add-container")).not.toBeNull();
		alphaEl.querySelector(".jotline-collapse-toggle").click();
		await flush();
		expect(alphaEl.classList.contains("is-collapsed")).toBe(true);
		expect(document.querySelectorAll(".jotline-inline-add-container")).toHaveLength(0);
		alphaEl.querySelector(".jotline-collapse-toggle").click();
		await flush();
		expect(alphaEl.classList.contains("is-collapsed")).toBe(false);

		// Dissolving group closes its open group-end composer
		betaEl.querySelector(".jotline-group-actions button[data-icon='plus']").click();
		await tick();
		expect(document.querySelectorAll(".jotline-inline-add-container")).toHaveLength(1);
		const betaId = get(store.doc).groups.find((g) => g.name === "Beta").id;
		await store.dissolveGroup(betaId);
		await tick();
		expect(document.querySelectorAll(".jotline-inline-add-container")).toHaveLength(0);

		// Deleting target card closes its after-card composer
		const a1Card = findCardEl("A1");
		a1Card.querySelector(".jotline-card-actions button[data-icon='plus']").click();
		await tick();
		expect(document.querySelectorAll(".jotline-inline-add-container")).toHaveLength(1);
		const a1Id = get(store.doc).groups.find((g) => g.name === "Alpha").cards[0].id;
		await store.deleteCard(a1Id);
		await flush();
		expect(document.querySelectorAll(".jotline-inline-add-container")).toHaveLength(0);

		// Undo closes open composer
		const a2Card = findCardEl("A2");
		a2Card.querySelector(".jotline-card-actions button[data-icon='plus']").click();
		await tick();
		expect(document.querySelectorAll(".jotline-inline-add-container")).toHaveLength(1);
		await store.undo();
		await tick();
		expect(document.querySelectorAll(".jotline-inline-add-container")).toHaveLength(0);
	});

	it("preserves live DOM composer and input text on save failure for both group-end and after-card, and succeeds on retry", async () => {
		// 1. group-end save failure -> stays connected in live document and retries successfully
		const alphaEl = findGroupEl("Alpha");
		alphaEl.querySelector(".jotline-group-actions button[data-icon='plus']").click();
		await tick();

		const textarea = document.querySelector(".jotline-inline-add-textarea");
		await setComposerValue(textarea, "Unsaved group draft");
		vi.spyOn(vault, "modify").mockRejectedValueOnce(new Error("write error"));

		textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
		await flush();

		const remainingGroup = document.querySelector(".jotline-inline-add-textarea");
		expect(remainingGroup).not.toBeNull();
		expect(remainingGroup.isConnected).toBe(true);
		expect(remainingGroup.value).toBe("Unsaved group draft");
		expect(get(store.doc).groups.find((g) => g.name === "Alpha").cards.map((c) => c.content)).toEqual(["A1", "A2"]);

		// Retry succeeds
		remainingGroup.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
		await flush();
		expect(document.querySelector(".jotline-inline-add-textarea")).toBeNull();
		expect(get(store.doc).groups.find((g) => g.name === "Alpha").cards.map((c) => c.content)).toEqual([
			"A1",
			"A2",
			"Unsaved group draft",
		]);

		// 2. after-card save failure -> stays connected in live document and retries successfully
		const u1Card = findCardEl("U1");
		u1Card.querySelector(".jotline-card-actions button[data-icon='plus']").click();
		await tick();

		const cardTextarea = document.querySelector(".jotline-inline-add-textarea");
		await setComposerValue(cardTextarea, "Unsaved card draft");
		vi.spyOn(vault, "modify").mockRejectedValueOnce(new Error("write error"));

		cardTextarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
		await flush();

		const remainingCard = document.querySelector(".jotline-inline-add-textarea");
		expect(remainingCard).not.toBeNull();
		expect(remainingCard.isConnected).toBe(true);
		expect(remainingCard.value).toBe("Unsaved card draft");

		// Retry succeeds
		remainingCard.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
		await flush();
		expect(document.querySelector(".jotline-inline-add-textarea")).toBeNull();
		expect(get(store.doc).groups[0].cards.map((c) => c.content)).toEqual(["U1", "Unsaved card draft", "U2"]);
	});

	it("clears existing card selection when opening via card action + button", async () => {
		const u1Card = findCardEl("U1");
		u1Card.dispatchEvent(new MouseEvent("click", { bubbles: true, ctrlKey: true }));
		await tick();
		expect(document.querySelectorAll(".jotline-card.is-selected")).toHaveLength(1);
		const bar = document.querySelector('.jotline-selection-bar[aria-hidden="false"]');
		expect(bar.inert).toBe(false);

		const a1Card = findCardEl("A1");
		a1Card.querySelector(".jotline-card-actions button[data-icon='plus']").click();
		await tick();

		expect(document.querySelectorAll(".jotline-card.is-selected")).toHaveLength(0);
		expect(document.querySelector('.jotline-selection-bar[aria-hidden="true"]')).toBe(bar);
		expect(bar.inert).toBe(true);
		expect(document.querySelector(".jotline-inline-add-textarea")).not.toBeNull();
	});

	it("guards Escape and target-switching races during async submit, and keeps Cmd/Ctrl+Z inside the composer", async () => {
		// Record one history entry first so undo would mutate the doc if mistakenly triggered
		const alphaId = get(store.doc).groups.find((g) => g.name === "Alpha").id;
		await store.addCardToGroup(alphaId, "A3");
		await flush();
		expect(get(store.historyState).canUndo).toBe(true);

		// Open composer in Alpha and press Ctrl+Z inside textarea -> must NOT trigger JotLine undo
		const alphaEl = findGroupEl("Alpha");
		alphaEl.querySelector(".jotline-group-actions button[data-icon='plus']").click();
		await tick();
		const textarea = document.querySelector(".jotline-inline-add-textarea");
		textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true, cancelable: true }));
		await flush();
		expect(get(store.doc).groups.find((g) => g.name === "Alpha").cards.map((c) => c.content)).toEqual([
			"A1",
			"A2",
			"A3",
		]);
		expect(document.querySelector(".jotline-inline-add-textarea")).not.toBeNull();

		// Simulate slow async save: Escape during submit must NOT close composer,
		// and switching to Beta before Alpha's save resolves must NOT close Beta's composer.
		let resolveModify;
		const origModify = vault.modify;
		vi.spyOn(vault, "modify").mockImplementationOnce(
			(file, next) =>
				new Promise((resolve) => {
					resolveModify = async () => {
						await origModify(file, next);
						resolve();
					};
				})
		);

		await setComposerValue(textarea, "A4-slow");
		textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
		await tick();

		// Escape while submitting is ignored
		textarea.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
		await tick();
		expect(document.querySelector(".jotline-inline-add-textarea")).toBe(textarea);

		// Switch target to Beta while Alpha submit is still in flight
		const betaEl = findGroupEl("Beta");
		betaEl.querySelector(".jotline-group-actions button[data-icon='plus']").click();
		await tick();
		const betaTextarea = betaEl.querySelector(".jotline-inline-add-textarea");
		expect(betaTextarea).not.toBeNull();

		// Now resolve Alpha's save -> Alpha gets A4-slow, and Beta's newly opened composer stays open
		await resolveModify();
		await flush();
		expect(get(store.doc).groups.find((g) => g.name === "Alpha").cards.map((c) => c.content)).toEqual([
			"A1",
			"A2",
			"A3",
			"A4-slow",
		]);
		const activeBetaTextarea = findGroupEl("Beta").querySelector(".jotline-inline-add-textarea");
		expect(activeBetaTextarea).not.toBeNull();
		expect(activeBetaTextarea.isConnected).toBe(true);
	});
});

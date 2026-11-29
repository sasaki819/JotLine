<script lang="ts">
	/**
	 * @file InlineCardComposer.svelte
	 * @description グループ末尾または任意カードの直下に展開するインライン新規カード入力コンポーネント。
	 *
	 * 【主な機能】
	 * - 複数行テキスト入力（Enterで送信、Shift+Enterで改行、Escapeでキャンセル、IME変換中無視）
	 * - `[[` 内部リンクサジェスト（LinkSuggest）対応
	 * - 表示開始時の自動フォーカス
	 * - 二重送信防止および保存失敗時の入力テキスト保持
	 */
	import { onDestroy } from "svelte";
	import type { App } from "obsidian";
	import { t } from "../i18n";
	import LinkSuggest from "./LinkSuggest.svelte";

	export let app: App;
	/** カード送信ハンドラ（保存に成功したら true、失敗や無効時は false を返す） */
	export let onSubmit: (content: string) => Promise<boolean>;
	/** 入力キャンセル時のコールバック */
	export let onCancel: () => void;

	let content = "";
	let textareaEl: HTMLTextAreaElement;
	let linkSuggestComponent: LinkSuggest;
	let isSuggestOpen = false;
	let suggestQuery = "";
	let suggestStartPos = 0;
	let isSubmitting = false;
	let isDestroyed = false;

	onDestroy(() => {
		isDestroyed = true;
	});

	function focusTextarea(node: HTMLTextAreaElement) {
		node.focus();
	}

	function adjustHeight() {
		if (!textareaEl) return;
		textareaEl.style.height = "auto";
		textareaEl.style.height = `${Math.min(textareaEl.scrollHeight, 180)}px`;
	}

	function checkSuggest() {
		if (!textareaEl) return;
		const cursor = textareaEl.selectionStart;
		const textBefore = content.slice(0, cursor);
		const match = textBefore.match(/\[\[([^\]\r\n]*)$/);
		if (match) {
			suggestQuery = match[1];
			suggestStartPos = match.index!;
			isSuggestOpen = true;
		} else {
			isSuggestOpen = false;
		}
	}

	function handleInput() {
		adjustHeight();
		checkSuggest();
	}

	function handleSelectLink(name: string) {
		if (!textareaEl) return;
		const cursor = textareaEl.selectionStart;
		const before = content.slice(0, suggestStartPos);
		const after = content.slice(cursor);
		const inserted = `[[${name}]]`;
		content = before + inserted + after;
		isSuggestOpen = false;
		const newPos = before.length + inserted.length;
		setTimeout(() => {
			if (!textareaEl) return;
			textareaEl.selectionStart = textareaEl.selectionEnd = newPos;
			textareaEl.focus();
			adjustHeight();
		}, 0);
	}

	async function handleSubmit() {
		if (isSubmitting) return;
		const trimmed = content.trim();
		if (!trimmed) return;
		isSubmitting = true;
		try {
			const ok = await onSubmit(trimmed);
			if (ok && !isDestroyed) {
				content = "";
				isSuggestOpen = false;
				onCancel();
			}
		} finally {
			isSubmitting = false;
		}
	}

	function handleKeyDown(e: KeyboardEvent) {
		if (e.isComposing || e.keyCode === 229) return;
		if (isSubmitting) {
			if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
				e.preventDefault();
				e.stopPropagation();
			}
			return;
		}

		if (isSuggestOpen && linkSuggestComponent && linkSuggestComponent.hasSuggestions()) {
			if (e.key === "ArrowDown") {
				e.preventDefault();
				linkSuggestComponent.moveSelection(1);
				return;
			}
			if (e.key === "ArrowUp") {
				e.preventDefault();
				linkSuggestComponent.moveSelection(-1);
				return;
			}
			if (e.key === "Enter" || e.key === "Tab") {
				e.preventDefault();
				if (linkSuggestComponent.selectCurrent()) return;
			}
			if (e.key === "Escape") {
				e.preventDefault();
				e.stopPropagation();
				isSuggestOpen = false;
				return;
			}
		}

		if (e.key === "Enter" && !e.shiftKey) {
			e.preventDefault();
			handleSubmit();
		} else if (e.key === "Escape") {
			e.preventDefault();
			e.stopPropagation();
			onCancel();
		}
	}
</script>

<div class="jotline-inline-add-container">
	<LinkSuggest
		bind:this={linkSuggestComponent}
		{app}
		query={suggestQuery}
		isOpen={isSuggestOpen}
		onSelect={handleSelectLink}
	/>
	<textarea
		bind:this={textareaEl}
		bind:value={content}
		rows="2"
		placeholder={t("INLINE_ADD_PLACEHOLDER")}
		class="jotline-inline-add-textarea"
		use:focusTextarea
		on:input={handleInput}
		on:keydown={handleKeyDown}
	></textarea>
	<div class="jotline-inline-add-actions">
		<button
			class="mod-cta"
			disabled={isSubmitting || !content.trim()}
			on:click={handleSubmit}
		>
			{t("ADD_CARD_SUBMIT")}
		</button>
		<button disabled={isSubmitting} on:click={onCancel}>
			{t("CANCEL")}
		</button>
	</div>
</div>

<style>
	.jotline-inline-add-container {
		position: relative;
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin-bottom: 8px;
		padding: 10px 12px;
		background-color: var(--background-primary);
		border: 1px solid var(--interactive-accent);
		border-radius: 8px;
	}

	.jotline-inline-add-textarea {
		width: 100%;
		resize: vertical;
		background: var(--background-primary);
		color: var(--text-normal);
		border: 1px solid var(--background-modifier-border);
		border-radius: 4px;
		padding: 6px 8px;
		font-family: inherit;
		font-size: var(--font-text-size);
		line-height: 1.5;
		box-sizing: border-box;
	}

	.jotline-inline-add-textarea:focus {
		outline: none;
		border-color: var(--interactive-accent);
	}

	.jotline-inline-add-actions {
		display: flex;
		gap: 6px;
		align-items: center;
	}

	.jotline-inline-add-actions button {
		font-size: 0.8em;
		padding: 3px 10px;
		cursor: pointer;
	}
</style>

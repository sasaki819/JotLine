# JotLine

> **Stream-based Quick-Capture & Card Organizer for Obsidian**

JotLine is an Obsidian community plugin that bridges the gap between **rapid collection (quick capture)** and **structured organization**. 

Inspired by conversational chat apps (LINE, Slack), JotLine allows you to rapidly capture fleeting thoughts in a continuous stream, organize them into threaded cards via drag-and-drop, and seamlessly export clean Markdown to your clipboard or permanent notes.

---

## ✨ Features

- 💬 **Chat-Style Quick Capture**: A persistent bottom input bar designed for instantaneous idea capture without interrupting your workflow.
- 📐 **Resizable Input Area**: Drag the top handle of the input bar vertically to expand or shrink input height (40px–400px). Double-click the handle to reset to default.
- 🧵 **Thread Grouping, Inline Add & Accordion**: Group selected cards into named threads (`<!-- jotline:group name=YYYYMMDD-HHmmss -->`), add new cards directly to a group tail (`+` in the thread header) or immediately below any card (`+` on the card or right-click **Add card below**), and expand or collapse entire thread groups with the accordion chevron toggle (`chevron-down` / `chevron-right`).
- 🖱️ **Reordering & Positioning**: Reorder cards within threads using click action buttons (`arrow-up` / `arrow-down`), or drag-and-drop cards between threads with intuitive handles (`⠿`) and real-time drop-position previews (insertion lines and empty-group / collapsed-thread highlights).
- 🔀 **Drag & Drop Between JotLine and Notes**: Move cards, multi-selected cards, or whole threads (drag the thread header) from JotLine into any note in the editor, and drag selected text from a note into JotLine to turn it into a card. Also works between JotLine views of different files.
  - A normal drop **moves** (the original is removed); hold `Ctrl` (Windows / Linux) or `Option` (macOS) while dropping to **copy** instead.
  - Dropping into the JotLine input bar inserts the text there.
  - Dropping onto the same file (e.g. a JotLine view and an editor showing the same note) is not allowed.
  - Moves can be reverted with undo on each side (JotLine undo / editor undo). Desktop only.
- 🔗 **Internal Link Autocomplete (`[[`)**: Type `[[` in the capture bar, inline card add composer, or card inline editor to search and autocomplete notes from your vault.
- 🖼️ **Rich Paste Support**:
  - **Images**: Paste or drag images into the input bar—automatically saved to your vault attachments folder and inserted as `![[...]]`.
  - **Tables**: Copy tables from Excel, Google Sheets, or web pages and paste them directly as formatted Markdown tables.
- ✂️ **Card Split & Merge (`⬆️`)**:
  - **Split**: While editing a card, cut it into two at the cursor position (`✂️ Split at cursor`).
  - **Merge**: Merge a card with the one above (`⬆️`) with a clean single newline separation.
- 🎯 **Card Selection & Batch Operations**:
  - Click a card to select it on its own and set the range anchor.
    Use `Ctrl + Click` (`Cmd + Click` on macOS) to add or remove individual cards. Each card added this way becomes the new anchor.
  - Use `Shift + Click` to replace the selection with the range from the anchor card to the clicked card, including cards in collapsed threads.
    For example, click A, then `Shift + Click` D, then `Shift + Click` B to shrink the selection from A–D to A–B.
    When no cards are selected, `Shift + Click` selects just the clicked card and sets the anchor.
  - 2-row selection action bar (shown above the input bar while cards are selected) with semantic icons and hover tooltips:
    - 📁➕ **Group (`folder-plus`)**: Bundle selected cards into a new thread.
    - 📂➖ **Ungroup (`folder-minus`)**: Release cards back to the unclassified timeline.
    - 📋 **Copy (`copy`)**: Export selected cards as pure Markdown.
    - 🗑️ **Delete (`trash`)**: Batch delete selected cards.
  - Right-click context menu support for single or multi-selected cards, including **Send to group** (move cards to the end of an existing named group or ungroup them while preserving card selection).
- 🏷️ **Thread Header Management**:
  - Add a new card to the end of the thread (`+`, auto-expands if collapsed).
  - Toggle accordion collapse / expand (`chevron-down` / `chevron-right`).
  - Rename thread title in place (double-click title or click ✏️; auto-selects the text, saves on `Enter` or blur, and cancels on `Esc`).
  - Copy thread contents as Markdown (`copy`).
  - Dissolve thread back to unclassified cards (`folder-minus`).
  - Delete entire thread and its cards (`trash`).
- ↩️ **Undo / Redo**: Undo or redo any change made in JotLine (adding, editing, deleting, splitting, merging, moving, grouping, and more), as well as changes to the file made outside JotLine (e.g. in the standard editor). Use the `undo-2` / `redo-2` buttons in the JotLine header, keyboard shortcuts, or the commands `JotLine: Undo` / `JotLine: Redo`.
  - The history is kept per view, up to 100 steps, and is cleared when the view is closed or switched to another file.
  - Card selection is cleared after undo / redo.
- 📋 **Clean Markdown Export**: Copy cards, threads, or entire boards without internal HTML comment markers.
- 🌐 **Hybrid Design**:
  - Global scratchpad mode (`_jotline.md`, configurable in settings).
  - Open **any** Markdown note as a JotLine stream via `Open current note as JotLine`.
- 🌍 **Multi-language Support (i18n)**: Automatically detects Obsidian and system language settings (English and Japanese) with unified, concise, and action-oriented tooltips and UI text.
- 🤖 **AI-Agent Ready**: Keeps the Markdown format guide next to your scratchpad in sync with the bundled copy when automatic scratchpad creation is enabled. See the [guide update instructions](#before-updating-jotline).

---

## 💾 Data Format (Fail-safe Persistence)

JotLine stores cards and groups in standard Markdown using standalone HTML comments with the `jotline:` prefix.

Use double quotes around a group name containing spaces, as in `name="Design notes"`.

```markdown
<!-- jotline:group -->
<!-- jotline:card -->
First quick thought (unclassified)

<!-- jotline:card -->
Second quick thought with markdown:
- Bullet item 1
- Bullet item 2

<!-- jotline:group name="Design notes" -->
<!-- jotline:card -->
Topic header / parent thought
### Header 3 is supported
---

<!-- jotline:card -->
Follow-up thought in this thread
```

- **Failsafe**: Deleting the marker between two cards in the same group merges their text into a single card the next time JotLine opens the note.

### Upgrading notes that use the old markers

To keep existing card and group boundaries, manually rewrite the lines used as separators before updating the plugin.

| Old separator | New separator |
| :--- | :--- |
| `<!-- card -->` | `<!-- jotline:card -->` |
| `<!-- group -->` | `<!-- jotline:group -->` |
| `<!-- group: idea -->` | `<!-- jotline:group name=idea -->` |
| `<!-- group: Design notes -->` | `<!-- jotline:group name="Design notes" -->` |
| `<!-- group: Draft\Review -->` | `<!-- jotline:group name="Draft\\Review" -->` |

Inside a quoted group name, write `\\` for one backslash and `\"` for a double quote. See section 2.1 of the [data format specification](docs/architecture/02.Data-Format-Spec.md) for other characters.

- Legacy comments remain in the card body, including after saving.
- A note that uses only the old markers opens as one unclassified card.
- In a note with both formats, only the new markers create boundaries.

### Before updating JotLine

**Before updating, copy any personal additions to `_jotline.readme.md` into a separate note.** With **Auto-create scratchpad file** enabled (the default), JotLine replaces the entire file if it differs from the [bundled guide](_jotline.readme.md). This removes all custom edits.

JotLine checks the guide at startup and whenever you open the scratchpad.
It creates the guide if missing and leaves matching copies untouched.

| Scratchpad path | Guide path |
| --- | --- |
| `_jotline.md` (default) | `_jotline.readme.md` |
| `notes/capture.md` | `notes/_jotline.readme.md` |

Changing the scratchpad folder leaves the old guide in place.
To protect your notes, JotLine skips guide updates when the two paths match, even if capitalization differs.

---

## 🚀 Installation & Usage

### 📌 Installation

JotLine requires Obsidian **1.1.0** or later. You need two files, `main.js` and `manifest.json`. Get them in one of the following ways, then place them in your vault (see [Where to Place the Files](#where-to-place-the-files)).

#### Option A: Download from Releases (recommended)

Download `main.js` and `manifest.json` from the latest release on either **[GitHub Releases](https://github.com/sasaki819/JotLine/releases)** or **[GitLab Releases](https://gitlab.sasaki819.mydns.jp/open/jotline/-/releases)** (listed under the release's assets).

You can also download the files of a specific version directly (replace `vX.Y.Z` with the version, e.g. `v1.0.0`):

```text
# GitHub Releases
https://github.com/sasaki819/JotLine/releases/download/vX.Y.Z/main.js
https://github.com/sasaki819/JotLine/releases/download/vX.Y.Z/manifest.json

# GitLab Releases
https://gitlab.sasaki819.mydns.jp/open/jotline/-/releases/vX.Y.Z/downloads/main.js
https://gitlab.sasaki819.mydns.jp/open/jotline/-/releases/vX.Y.Z/downloads/manifest.json
```

The changes in each version are listed in [CHANGELOG.md](CHANGELOG.md).

#### Option B: Build from source

The plugin bundle `main.js` is a build artifact and is **not** included in this repository. To build it yourself, use Node.js / npm (Windows / Mac / Linux compatible).

```bash
# Install dependencies
npm install

# Production build (generates main.js in the repository root)
npm run build
```

After the build, you need the following **two files** from the root of this repository:
- `main.js` (plugin executable, generated by the build)
- `manifest.json` (plugin manifest)

#### Where to Place the Files
Create a folder named `jotline` inside your Obsidian vault's plugins folder and copy (or symlink) the files there:

```text
Your Vault/
  └─ .obsidian/
      └─ plugins/
          └─ jotline/           ← Create this folder
              ├─ main.js        ← Copy here
              └─ manifest.json  ← Copy here
```

> [!TIP]
> - The `.obsidian` folder is hidden by default. On macOS, press `Cmd + Shift + .` in Finder; on Windows, check "Hidden items" under the "View" tab in File Explorer.
> - CSS styles are bundled inside `main.js`, so a separate `styles.css` is not required.

#### Enabling in Obsidian
1. Open Obsidian (or reload if it is already open).
2. Go to **Settings** (gear icon) → **Community plugins**.
3. Click the **Reload plugins (🔄)** icon next to "Installed plugins".
4. Locate **JotLine** in the list and toggle the switch to **enable** it.
5. On initial launch, with **Auto-create scratchpad file** enabled, JotLine creates the scratchpad if needed and places the format guide in the same folder. With the default path, both `_jotline.md` and `_jotline.readme.md` are in the vault root.
6. Click the ribbon icon (💬) on the left sidebar, or open the Command Palette (`Ctrl/Cmd + P`) and run `JotLine: Open JotLine scratchpad` to start!

---

## ⌨️ Commands & Shortcuts

| Action | How to access |
| :--- | :--- |
| **Open Scratchpad** | Ribbon icon (💬) or command palette: `JotLine: Open JotLine scratchpad` (opens in the right sidebar) |
| **Open Note as JotLine** | Note `...` menu / file explorer context menu, or command: `JotLine: Open current note as JotLine` |
| **Switch Back to Markdown** | Click `📝 Markdown` in the JotLine header |
| **Send Memo** | `Enter` in input bar |
| **New Line in Input** | `Shift + Enter` in input bar |
| **Add Card to Group** | Click `+` in a thread header (auto-expands if collapsed), then `Enter` to add (`Shift + Enter` for newline, `Esc` to cancel) |
| **Add Card Below** | Click `+` on a card or right-click → **Add card below**, then `Enter` to add (`Shift + Enter` for newline, `Esc` to cancel) |
| **Autocomplete Internal Link** | Type `[[` in input bar, inline card add box, or edit box, use `↑`/`↓` and `Enter` / `Tab` |
| **Select One Card** | Click a card |
| **Add or Remove One Card** | `Ctrl + Click` (`Cmd + Click` on macOS) |
| **Select a Range of Cards** | `Shift + Click` to replace the selection with the range from the anchor card |
| **Clear Card Selection** | Click a blank area in the timeline, press `Esc` in the JotLine view, or click `✕` in the selection bar |
| **Send Cards to Group** | Right-click card(s) → **Send to group** → choose target group or **Ungroup** (selection is preserved) |
| **Inline Edit Card** | Double-click card or click ✏️ |
| **Save Inline Edit** | `Cmd/Ctrl + Enter` |
| **Split Card** | In edit mode, place cursor and click `✂️ Split at cursor` |
| **Merge with Above Card** | Click `⬆️` |
| **Move Card Up / Down** | Click `arrow-up` / `arrow-down` button on card |
| **Resize Input Bar** | Drag handle above input bar (double-click to reset) |
| **Collapse / Expand Thread** | Click `chevron-down` / `chevron-right` on thread header |
| **Move Cards / Thread into a Note** | Drag cards (or a thread header) from JotLine and drop into another note's editor; hold `Ctrl` / `Option` to copy |
| **Turn Note Text into a Card** | Select text in a note and drag it onto a JotLine view of another file; hold `Ctrl` / `Option` to copy |
| **Undo** | `Cmd/Ctrl + Z` in the JotLine view, the `undo-2` button in the header, or command: `JotLine: Undo` (no default hotkey) |
| **Redo** | `Cmd/Ctrl + Shift + Z` or `Ctrl + Y` in the JotLine view, the `redo-2` button in the header, or command: `JotLine: Redo` (no default hotkey) |

> In the card editor, inline card add box, thread-name editor, and a non-empty input bar, `Cmd/Ctrl + Z` performs the text field's own undo instead. In an empty input bar, it undoes the last JotLine change (e.g. right after sending a memo).

> Command names and button labels above are the English ones; they are shown in Japanese when Obsidian's language is set to Japanese.

---

## 🛠️ Development

```bash
# Install dependencies
npm install

# Run tests
npm test

# Build for development (watch mode)
npm run dev

# Production build
npm run build

# Type check (lint)
npx tsc --noEmit
```

GitLab CI runs AIco diagnostics (`aico_doctor`), the tests, the type check, and the production build for merge requests, the `main` branch, and tags (see `.gitlab-ci.yml`). The built `main.js` and `manifest.json` are kept as job artifacts of the `build` job for 30 days.

### 🚢 Releasing

Releases are created by GitLab CI when a version tag (`vX.Y.Z`) is pushed, and the mirrored repository on GitHub (`https://github.com/sasaki819/JotLine`) also creates a matching GitHub Release via GitHub Actions (`.github/workflows/release.yml`). On GitLab, the files are uploaded to the project's Generic Package Registry (package `jotline`) and attached to the release; on GitHub, `main.js` and `manifest.json` are attached directly as release assets. In both places, the release notes are taken from `CHANGELOG.md`.

1. Update `version` in both `manifest.json` and `package.json` to the new version (`X.Y.Z`).
2. Add the dated version section `## [X.Y.Z] - YYYY-MM-DD` to `CHANGELOG.md` and move any `## [Unreleased]` entries into it. This section becomes the release notes.
3. Check locally that the versions and the changelog are consistent:
   ```bash
   node scripts/release.mjs check vX.Y.Z
   ```
4. Commit the changes and merge them into `main`.
5. Tag the commit on `main` and push the tag:
   ```bash
   git tag vX.Y.Z
   git push origin vX.Y.Z
   ```

The release pipeline fails (and no release is created) if the tag does not match the `version` in `manifest.json` / `package.json`, or if `CHANGELOG.md` has no section for the version. Tags that are not in the `vX.Y.Z` form only run the checks and the build on GitLab CI and do not publish a release.

To create a GitHub Release retroactively for an existing mirrored tag (e.g. `v1.0.0`), run the **Release** workflow manually via GitHub Actions (`workflow_dispatch`) with **Use workflow from** kept on `main` (the default branch) and enter the tag name in the `tag` input field.

---

## 📄 License

MIT License. See [LICENSE](LICENSE) for details.

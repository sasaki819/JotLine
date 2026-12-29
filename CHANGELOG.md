# Changelog

All notable changes to JotLine are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Each release section (`## [X.Y.Z] - YYYY-MM-DD`) is used as the release notes on GitLab Releases and GitHub Releases.

## [2.0.1] - 2026-12-29

### Before updating JotLine

**Before updating, copy any personal additions to `_jotline.readme.md` into a separate note.**
With **Auto-create scratchpad file** enabled (the default), JotLine replaces the entire file next to your scratchpad if it differs from the bundled guide.
This includes note properties and custom edits, even if you created the file yourself.

### Fixed

The guide could still show outdated card markers after an upgrade or be missing from a custom scratchpad folder.
JotLine checks the guide at startup and whenever you open the scratchpad.
It creates a missing guide next to the scratchpad and leaves matching copies untouched.

- The default scratchpad `_jotline.md` uses `_jotline.readme.md` in the vault root.
- A scratchpad at `notes/capture.md` uses `notes/_jotline.readme.md`.

Changing the scratchpad folder leaves the old guide in place.
JotLine skips guide updates when the two paths match, even if capitalization differs.

## [2.0.0] - 2026-12-07

### Breaking change: migrate note separators before upgrading

**Before updating JotLine, manually rewrite the separator lines in your notes to keep their cards and groups.**
A note that uses only 1.x separators opens as one ungrouped card in 2.0.0.
The note text and old comments remain in the card body.

| 1.x separator | 2.0.0 separator |
| :--- | :--- |
| `<!-- card -->` | `<!-- jotline:card -->` |
| `<!-- group -->` | `<!-- jotline:group -->` |
| `<!-- group: Design notes -->` | `<!-- jotline:group name="Design notes" -->` |

For group names with special characters and instructions for updating an existing vault's `_jotline.readme.md`, see the [2.0.0 migration guide](https://github.com/sasaki819/JotLine/blob/v2.0.0/README.md#upgrading-notes-that-use-the-old-markers).

### Changed

- Click a card to select it on its own. Use `Ctrl + Click` (`Cmd + Click` on macOS) to toggle individual cards.
- Use `Shift + Click` to extend or shrink the selection from the anchor, including cards in collapsed groups. With no selection, the clicked card becomes the anchor.
- Click an empty area of the timeline to clear the selection.

## [1.1.0] - 2026-11-30

### Added

- Inline card creation: click `+` in a thread header to add a card to the end of that group (auto-expanding collapsed threads), or click `+` on a card / choose **Add card below** from the card context menu to insert a card directly below it. Supports `[[` internal link autocomplete, `Enter` to submit, `Shift + Enter` for a newline, and `Esc` to cancel.
- Send cards to group: right-click a card (or multi-selected cards) and use the **Send to group** menu to move cards to the end of an existing named group or ungroup them.
- Drag-and-drop position preview: displays a real-time drop indicator (insertion line, empty-group highlight, or collapsed-thread highlight) while dragging cards or threads within a view or across views.
- Automated GitHub Releases workflow (`.github/workflows/release.yml`) that publishes `main.js` and `manifest.json` on version tags (`vX.Y.Z`) and supports retroactive releases via `workflow_dispatch`.

### Changed

- New cards sent from the main input bar are now always appended at the end of the file (creating or reusing the trailing ungrouped section).
- Thread rename editing now auto-focuses and selects the existing name on start, confirms on `Enter` or blur (ignoring IME composition), and cancels on `Escape`, replacing the inline save / cancel buttons.
- Card selection is now preserved after moving cards to a group or ungrouping them, making consecutive operations easier.

### Removed

- Legacy card **Reply** action (which simultaneously created a new thread and appended a card when used on an ungrouped card) has been removed in favor of the unified **Add card below** (`+`) flow.

### Fixed

- Automatically clean up empty ungrouped sections so unused drop zones are no longer left behind when cards are moved, deleted, or ungrouped.
- Unified vertical spacing between cards across consecutive ungrouped sections.

## [1.0.0] - 2026-10-22

First release.

### Added

- Chat-style quick capture: a persistent input bar at the bottom of the view adds each memo as a card (`Enter` to send, `Shift + Enter` for a new line). The input area can be resized by dragging its top handle.
- Threads: reply to a card to start or extend a thread, group selected cards into a thread, ungroup or dissolve threads, rename and delete threads, and collapse / expand them.
- Card operations: inline editing, split at the cursor, merge with the card above, move up / down, and reordering by drag and drop.
- Multi-select (`Shift + Click`, `Cmd/Ctrl + Click`) with a selection action bar and a context menu for grouping, ungrouping, copying, and deleting.
- Clean Markdown export: copy a card, a thread, the selected cards, or the whole file without the internal HTML comment markers.
- Undo / redo for every change made in JotLine and for changes made to the file outside JotLine, via the header buttons, keyboard shortcuts (`Cmd/Ctrl + Z`, `Cmd/Ctrl + Shift + Z`, `Ctrl + Y`), and the commands `JotLine: Undo` / `JotLine: Redo`.
- Drag and drop between JotLine and notes, and between JotLine views of different files: move cards, multi-selected cards, or whole threads into a note, and turn text selected in a note into a card. Hold `Ctrl` (Windows / Linux) or `Option` (macOS) while dropping to copy instead of moving (desktop only).
- Internal link autocomplete (`[[`) in the input bar and the card editor.
- Rich paste in the input bar: images are saved as vault attachments, and tables from spreadsheets or web pages are converted to Markdown tables.
- Global scratchpad (`_jotline.md` by default, configurable) and the command `Open current note as JotLine` to open any Markdown note as a JotLine stream.
- English and Japanese UI.
- `_jotline.readme.md` is generated in the vault to describe the data format for AI agents.
- Data is stored in plain Markdown with non-destructive HTML comment markers (`<!-- group -->`, `<!-- card -->`).

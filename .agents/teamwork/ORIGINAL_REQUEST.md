# Original User Request
## Initial Request — 2026-12-25T13:12:06Z
- if required redsdign the project 
- i want this project scalable in future with new different features (not decide yet)
- fix all the bugs
- use a subagent as a user (musicial that have expert knowledge of music and notation writing)
- i want production web app for writing the notation

Relevant context from earlier in this conversation (repository at /home/antigravity/Adityatandp/Swarlipi-Studio, code review findings for "fix all the bugs"):
> I reviewed the repository (`index.html`, `README.md`, `tests/modifiers.test.html`, and `tests/pdf-pagination.test.js`). The existing Node test suite passes:
> `node --test tests/pdf-pagination.test.js  →  3/3 passed`
>
> High Severity:
> 1. Stored/Reflected XSS & unvalidated project files: `index.html` writes raw `av.swaras[b]` via `innerHTML` (line 1204), and `openProjectFile` (lines 1307-1330) only checks `loaded && Array.isArray(loaded.sections)` before assigning `state = loaded` and calling `pushHistory()` + `render()`. Opening a crafted `.swarlipi` file executes arbitrary JS and persists it into `localStorage`. Malformed files missing `avartans`, `swaras`, or `lyrics` overwrite `state` and `localStorage` before crashing in `render()`.
> 2. Caret lands in the outer span when typing with multiple pending modifiers: `makeModifiedSwara` (lines 906-915) nests spans in `pendingModifiers` insertion order, and both `handleSwaraBeforeInput` (lines 989-993) and `finishSwaraComposition` (lines 1035-1039) finish with `range.selectNodeContents(note); range.collapse(false);`. With two pending modifiers, that collapsed caret sits inside the outer span but after the inner span, so typing a multi-character Roman note (`R` then `e`) can drop `e` outside the inner modifier. Also `typingModifierSpan` is not cleared on `selectionchange` or in `render()`.
> 3. `Ctrl+Shift+Z` / `Cmd+Shift+Z` runs Undo instead of Redo, and global Undo hijacks cell editing: lines 1537-1545 check `(e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z'` without checking `!e.shiftKey`. Because `input` events only call `saveAutoSave()` (not `pushHistory()`), pressing `Ctrl+Z` while still focused in a cell calls app-level `undo()` and discards the current uncommitted edit instead of undoing the last keystroke.
> 4. Tanpura stop race condition & missing `B` note: `stopTanpura` (lines 1512-1525) mutates the shared `tanpuraOscs` array inside a `320ms` `setTimeout`. Toggling OFF then ON within 320ms causes the stale timer to stop the new oscillators while leaving the old ones playing indefinitely. `tanpuraGain` is also never disconnected. `#tanpuraKey` (lines 410-422) goes from `C` (130.81) to `A#` (233.08) and omits `B` (246.94).
>
> Medium Severity:
> 5. `insertKanNote` (lines 832-860) and `applyNotationWrap` (lines 862-887) do not verify `selectedCell.field === 'swaras'` or `selectedCell.el.isConnected` (unlike `insertSwara` at line 918), allowing spans to be injected into lyric cells while `syncSelectedCellState` saves `el.textContent`, desyncing DOM and state. Both also check only `el.contains(sel.anchorNode)` rather than both `range.startContainer` and `range.endContainer`.
> 6. Duplicate modifier wrapping on selected notes: `applyModifier` (lines 1078-1089) unconditionally wraps the selection in a new `<span>` instead of toggling off (unlike pending modifiers at lines 1091-1092). CSS rule for stacked `tivra` + `taar` (lines 198-201) moves whichever pseudo-element is inner to `-1.2em`, so vertical mark ordering flips depending on click order.
> 7. Metadata & section title edits skip undo history: `updateMeta` (lines 769-772) and section `titleInput` handler (lines 1143-1146) only call `saveAutoSave()`, so undoing a subsequent cell edit silently reverts earlier title/metadata changes.
> 8. No `paste` sanitization in `contentEditable` cells.
> 9. PDF export & download edge cases: `.avartan-wrapper` has `overflow-x-auto` and `.avartan-grid` has `min-w-[660px]` (lines 1182-1185), clipping horizontally on narrow/mobile viewports; `getPdfPageRanges` (line 1356) uses `canvas.width / Math.ceil(containerWidth)` instead of `canvas.width / containerWidth`; `exportToPDF` (line 1426) assumes `ranges.length > 0` without filling the temporary canvas background white before JPEG encoding; `saveProjectFile` (lines 1300-1303) revokes the object URL synchronously right after `a.click()`; `filename` sanitization `(state.title || 'default').trim().replace(/\s+/g, '_')` (lines 1299, 1396) produces `.swarlipi`/`.pdf` for whitespace-only titles and leaves invalid Windows/macOS filename characters (`/\:*?"<>|`).
> 10. Silent truncation when changing Taal: `handleTaalChange` (lines 774-789) truncates beats when switching to a shorter taal without warning the user or mentioning Undo in the toast.
>
> Low Severity & Polish:
> - Overlapping timers in `showToast` (lines 725-732) and `saveAutoSave` (lines 675-686) don't clear previous `setTimeout` IDs.
> - Accessibility & touch UX: `<html lang="hi">` wraps a primarily English UI; modals lack `role="dialog"`, `aria-modal="true"`, Escape-key handling, and backdrop click-to-close; metadata `<label>` elements lack `for` attributes; icon-only buttons (`↩`, `↪`, `⌨️`, `×`) lack `aria-label`; `contentEditable` cells lack `role="textbox"` and beat-specific `aria-label`s; delete-line button (line 1261) uses `opacity-0 group-hover:opacity-100` (hidden on touch/keyboard focus); shortcuts modal says `Tab / Shift+Tab` moves between beats, though it also tabs through lyric cells and delete-line buttons.
> - Unpinned CDNs & PWA claim: lines 17 and 20 load `cdn.tailwindcss.com` (Play CDN) and `html2pdf.js` without SRI; inline `data:` manifest (line 14) has no icons or service worker.
> - IME timing: `compositionend` (lines 1216-1219) defers `finishSwaraComposition` with `setTimeout(..., 0)`, leaving `composingSwara = true` briefly during rapid input.
> - Minor docs/notation notes: `README.md` line 13 mentions `०` for Khali though `TAALS` uses ASCII `0`; `README.md` line 30 still references renaming `swarlipi_editor.html`; Rupak uses `{ 0: '0', 3: '1', 5: '2' }` (line 612) — double-check whether `0 / 2 / 3` or `0 / 1 / 2` is preferred.
> - Tests: `tests/pdf-pagination.test.js` slices code from `index.html` by exact whitespace indentation; `tests/modifiers.test.html` doesn't cover multi-character Roman typing across both modifier orders, Kan/Group/Meend on lyric cells, paste handling, or project-file validation, and has no CI runner.

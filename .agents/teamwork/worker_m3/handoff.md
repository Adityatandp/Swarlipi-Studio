# Worker M3 Handoff — AST-Backed Editor, Accessible UI, Storage & Ornaments

**Type:** Hard Handoff (Milestone M3 Complete)
**Agent:** `worker_m3`
**Timestamp:** 2026-12-25T13:39:30Z
**Repository:** `/home/antigravity/Adityatandp/Swarlipi-Studio`

---

## 1. Observation

### 1.1 Exact Files Created / Updated (18 Files — Strict Exclusive Ownership)
- **UI Layer (`src/ui/`):**
  - `src/ui/dom.ts` — safe `el()`, `svg()`, `text()`, `appendChildren()`, `clearNode()` builders (zero `innerHTML`/`outerHTML`/`insertAdjacentHTML`).
  - `src/ui/icons.ts` — crisp inline SVG icons via `createElementNS`.
  - `src/ui/toast.ts` — timer-safe `ToastManager` (`role="status"`, `aria-live="polite"`, `aria-atomic="true"`, `data-kind`, clears prior `setTimeout`).
  - `src/ui/modal.ts` — accessible `ModalManager` (`role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trap + restore on close, Escape & backdrop click close).
  - `src/ui/header.ts` — `StudioHeader` with Brand, Auto-save badge, segmented script toggle `अ` | `Sa` | `S` (`aria-pressed`), Undo/Redo/Shortcuts/New buttons with `aria-label`, and plugin toolbar slots.
  - `src/ui/metadataBar.ts` — `MetadataBar` with all 14 built-in taals + Rupak tooltip/note, Theka row / Split 8+8 / Legend toggles, collapsible extended Raga metadata strip (Thaat, Aaroh, Avaroh, Pakad, Vadi, Samvadi, Samay, Form, Scale/Sa, BPM), `<label for>` on every field, mirrored `.meta-value-print` `.print-only` spans, undo-tracked edits with `groupKey` coalescing, and Taal-switch confirmation modal (Cancel / Truncate undoable / Reflow).
  - `src/ui/keypad.ts` — floating bottom `role="toolbar"` `KeypadDock` with script-matched swaras (zero trailing spaces), Komal/Tivra/Taar/Mandra/Ati-Taar/Ati-Mandra, Group, Meend, X-Meend (cross-beat SVG arc), collapsible Pre/Post modifier-aware Kan picker, Khatka `( )`, Andolan `~`, Gamak `≈`, `ऽ`, `-`, Clear Cell, and `pointerdown` `preventDefault()` + `rememberSwaraSelection()` on ALL buttons.
  - `src/ui/shortcuts.ts` — `CommandRegistry`-bound global dispatcher (`Ctrl+Shift+Z`/`Cmd+Shift+Z`/`Ctrl+Y` → Redo, cell-local `Ctrl+Z` safety for dirty cells, dynamic plugin keybindings) + accurate Shortcuts modal.
- **Editor Layer (`src/editor/`):**
  - `src/editor/astRenderer.ts` — one-way AST → canonical flat DOM renderer (`.swara-note[data-alteration][data-octave]`, `.swara-kan[data-kan-pos]`, `.swara-group`, `.swara-meend`, `.swara-ornament[data-ornament]`, `.swara-rest`).
  - `src/editor/domToAst.ts` — live editable cell `childNodes` → clean sanitized AST parser stripping foreign/dangerous tags, `<br>`, `<div>`, normalizing `\u00a0` → `' '`, keeping punctuation outside modifier spans.
  - `src/editor/selection.ts` — `EditorSelectionService` verifying `el.isConnected`, enforcing full Range containment (`startContainer` AND `endContainer`), clearing `typingModifierSpan` on `selectionchange`/`focus`/`blur`/`render()`, clearing pending modifiers when leaving swara cells, and preserving saved range across keypad `pointerdown`.
  - `src/editor/meendOverlay.ts` — crisp SVG quadratic Bezier arc overlay for `AvartanNode.meendSpans`, recalculating via `ResizeObserver` / window resize.
  - `src/editor/cellController.ts` — editing engine with caret-safe multi-char Roman typing inside a single flat `.swara-note` text node, synchronous `compositionend` (zero `setTimeout(..., 0)`), `compositioncancel` reset, plain-text `paste` sanitization, `Enter` blocking (`keydown` + `beforeinput`), row-locked `Arrow`/`Tab` navigation, non-destructive Pre/Post modifier-aware Kan insertion, toggle-off/mutually-exclusive modifiers, cross-beat Meend two-click workflow, and dirty-cell undo safety.
  - `src/editor/gridView.ts` — 10 section presets (incl. freeform unmetered Alaap), editable undo-tracked `titleInput`, metered 4-row grid + optional 5th Theka bols row + optional 8+8 split view, line actions outside `.avartan-scroll` (Add, Duplicate, Move Up, Move Down, Delete), `role="textbox"` + beat-specific `aria-label`s, `lang="hi"` on Devanagari cells, and Bhatkhande notation legend.
- **Built-in Plugins & Entry:**
  - `src/plugins/builtin-notation/index.ts` — registers all 14 symbols and 15 notation commands into `SymbolRegistry` & `CommandRegistry`.
  - `src/plugins/builtin-storage/index.ts` — `LocalStorageAdapter` (`swarlipi_studio_v4_doc` with non-destructive `swarlipi_studio_v3_autosave` fallback migration), timer-safe debounced `AutoSaveController`, honest `'Save failed'` error status on quota/storage errors.
  - `src/main.ts` — full app bootstrap with self-hosted fonts, all 5 CSS files, built-in taals/notation/storage plugins, clean `createStudioApp()` export, SW update toast (`"Update available — Reload"`), and plugin toolbar slots.
- **Tests:**
  - `tests/dom/editor-and-modifiers.test.ts` — 15 comprehensive Vitest + jsdom behavioral tests covering modifiers, click-order invariance, multi-char Roman typing, punctuation stripping, synchronous IME, Pre/Post modifier-aware Kan, ornaments, cross-beat Meend SVG, lyric guards, paste sanitization, Enter blocking, Redo/dirty-cell Undo, metadata/section-title Undo, Taal-switch modal (Cancel/Truncate/Reflow), ARIA/modals/labels/toast timers, v3→v4 migration, quota failure badge, live transliteration, row-locked nav, and musical hints.

No files in `src/core/**`, `src/plugins/builtin-taals/**`, `src/styles/**`, `public/*`, `README.md`, or `tests/e2e/**` were modified.

### 1.2 Real Bugs Caught & Fixed During M3 Test Run
1. **`typingModifierSpan` cleared immediately after creation:** `CellController.handleBeforeInput` called `setTypingModifierSpan(span)` before `clearPendingModifiers()`, and `clearPendingModifiers()` reset `typingSpan = null`, causing `'Re'` to stay `'R'`. Fixed by calling `clearPendingModifiers()` first.
2. **jsdom `isContentEditable` quirk in dirty-cell Undo guard:** `src/ui/shortcuts.ts` checked only `activeEl.isContentEditable`, which is unset in jsdom. Updated to check `activeEl.isContentEditable || activeEl.getAttribute('contenteditable') === 'true'`.
3. **Phantom Undo entries from no-op `updatedAt` bumps:** Focusing and blurring a cell (or dispatching unchanged meta/section-title values) stamped a new millisecond `doc.meta.updatedAt`, defeating `DocumentStore` snapshot deduplication. Fixed in `cellController.ts`, `gridView.ts`, and `metadataBar.ts` to only bump `updatedAt` when content actually changed.

### 1.3 Final Verification Outputs (After All Edits)
Command: `npm run typecheck && npm run lint && npm test && npm run build && npm run format` → **exited `0`**:
- `npm run typecheck` (`tsc --noEmit`): exited `0`, zero errors.
- `npm run lint` (`eslint src tests`): exited `0`, zero errors/warnings.
- `npm test` (`vitest run`, v5.1.2):
  - `Test Files  9 passed (9)`
  - `Tests       50 passed (50)`
  - `tests/dom/editor-and-modifiers.test.ts` (15 tests) — 1414ms
  - All 8 prior unit test files (35 tests) still pass with zero regressions.
- `npm run build` (`tsc --noEmit && vite build`): exited `0`, built in `402ms`:
  - `dist/index.html` (`1.22 kB`)
  - `dist/assets/index-CxI__ldy.css` (`35.97 kB`, gzip `7.20 kB`)
  - `dist/assets/index-B_ZghneT.js` (`125.92 kB`, gzip `34.75 kB`)
  - All 8 `.woff2` font files emitted cleanly.
- `npm run format` (`prettier --check "src/**/*.{ts,css}" "tests/**/*.ts"`): `All matched files use Prettier code style!`
- `node --check dist/sw.js`: `OK: dist/sw.js valid`
- XSS sink grep (`grep -rnE 'innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(' src`): **zero executable hits** (only 2 doc comment mentions in `src/editor/astRenderer.ts:117` and `src/ui/dom.ts:3`).

---

## 2. Logic Chain

1. Every assigned bug from `ORIGINAL_REQUEST.md` and `explorer_survey_1` (#2, #3, #5, #6, #7, #8, #10, Low, A1, A4, A6, A9, A10, A11, A13, A15, A16, A17, A18) is addressed structurally by the AST renderer/parser, `EditorSelectionService`, `CellController`, `GridView`, `MetadataBar`, `KeypadDock`, `ModalManager`, `ToastManager`, and `LocalStorageAdapter`.
2. Non-grid-disruptive store subscriptions (`NON_GRID_RERENDER_REASONS` + `meta:*` skip) keep caret/focus stable during typing while updating headers, script pills, print mirrors, and Undo/Redo state immediately.
3. Three real defects caught by the new jsdom suite were fixed minimally and verified with a clean full re-run.

---

## 3. Caveats

- **Note for M4 (`builtin-tanpura`, `builtin-file-io`, `builtin-pdf`):**
  - Exact plugin toolbar slot IDs exposed by `StudioHeader` (`src/ui/header.ts`):
    - `group: 'left'` → **`#header-slot-left`** (`data-slot="toolbar-left"`)
    - `group: 'center'` → **`#header-slot-center`** (`data-slot="toolbar-center"`) — recommended for **`builtin-tanpura`**
    - `group: 'right'` → **`#header-slot-right`** (`data-slot="toolbar-right"`) — recommended for **`builtin-file-io`** and **`builtin-pdf`**
  - Register via `ctx.ui.toolbar.register({ id, group, order, render(container) { ... } })` and register shortcuts (e.g., `Alt+T`, `Mod+S`, `Mod+O`) in `ctx.commands` (`shortcuts.ts` automatically dispatches registered chords and lists them in the Shortcuts modal!).
  - Use `app.registerPlugin(plugin)` (or pass `extraPlugins` to `createStudioApp`) — or directly call `plugins.register` + `plugins.activate` + `header.mountPluginSlots()` in `src/main.ts`.
  - Keypad plugin slot: `ctx.ui.keypad` (`data-slot="keypad"`).
- **Minimal CSS classes not modified in `src/styles/`:** To respect M1's stylesheet ownership, `src/styles/*` was left untouched. Minor visual polish for helper classes (`meta-actions-row`, `meta-prefs-bar`, `meta-toggle-label`, `meta-rupak-hint`, `kan-picker-bar`, `keypad-label`, `toolbar-slot-item`) can be verified/added if desired during M5 live browser QA.
- **Live browser rendering:** All 50 unit + jsdom tests pass; real Chromium visual/pointer verification will run in M5 alongside the E2E suite.

---

## 4. Conclusion

Milestone M3 is **complete and verified**. The full AST-backed editor, accessible UI chrome, modifier-aware Pre/Post ornaments, cross-beat Meend SVG overlay, 10 section presets with freeform Alaap, Taal-switch confirmation modal, `LocalStorageAdapter` v3→v4 migration with honest quota errors, and 15 new jsdom behavioral tests all pass strict TypeScript, ESLint, Vitest (9/9 files, 50/50 tests), Vite production build, SW syntax check, and Prettier cleanly.

---

## 5. Verification Method

Run in `/home/antigravity/Adityatandp/Swarlipi-Studio`:
```bash
npm run typecheck && npm run lint && npm test && npm run build && npm run format
node --check dist/sw.js
grep -rnE 'innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(' src
```

**Expected:** Exit `0`; 9/9 test files (50/50 tests) pass; Vite build succeeds; Prettier reports all matched files conform; `dist/sw.js` valid; zero executable XSS sinks.

**Invalidation conditions:**
- Any executable `innerHTML`/`outerHTML`/`insertAdjacentHTML`/`document.write`/`eval` added to `src/`.
- Re-introducing `setTimeout(..., 0)` in `compositionend`.
- Calling `clearPendingModifiers()` after `setTypingModifierSpan()`.
- Unconditionally bumping `doc.meta.updatedAt` on no-op cell/metadata edits.

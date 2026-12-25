# Handoff Report — Explorer 1: Codebase Audit & Bug Verification

**Repository:** `/home/antigravity/Adityatandp/Swarlipi-Studio`
**Commit Audited:** `cec8cf22eaea08ba41e68b7b1a87d6dd2ecaf807` (`main`, clean except untracked `.agents/`)
**Date:** 2026-12-25
**Handoff Type:** Hard (read-only audit complete)

**Core Summary:** Swarlipi Studio is a 1,554-line single-file browser editor (`index.html`) with 2 test files (`tests/pdf-pagination.test.js`, passing 3/3 on Node v22.23.5, and `tests/modifiers.test.html`, passing in headless Chromium with external CDNs aborted). All 4 High, 6 Medium, and Low issues from `ORIGINAL_REQUEST.md` were verified against exact lines (with one important empirical nuance on Bug #2 in Chromium), and **18 additional bugs/risks** were uncovered — including live-reproduced Flexbox space collapsing (`0px` gap between adjacent modifier spans), pending modifier leaking from lyric cells to swara cells, prototype-key lookup crash in `TAALS`, `confirmNewSheet()` crash on unknown `taal`, hard offline dependency on `cdn.tailwindcss.com`, `@media print` omissions, and `delLineBtn` clipping under `overflow-x-auto`.

---

## 1. Observation

### 1.1 Repository & Git State
- Files in repo (excluding `.agents/`):
  - `index.html` (1,554 lines, 63,305 bytes)
  - `README.md` (41 lines, 2,460 bytes)
  - `tests/modifiers.test.html` (172 lines, 9,419 bytes)
  - `tests/pdf-pagination.test.js` (54 lines, 1,974 bytes)
- `git status`: `On branch main`, up to date with `origin/main`; only `.agents/` is untracked.
- Recent history (`git log -n 10 --stat`): 9 commits total, all on `2026-12-25`, culminating in:
  - `cec8cf22` — `Support combined modifiers on the next swara` (+287/-35)
  - `09845864` — `Fix swara modifier selection and octave dots` (+148/-14)
  - `754dbca2` — `Fix PDF row pagination and footer text` (+154/-38)
  - `dd614327` — `Improve PDF pagination and footer alignment` (+22/-9)
  - `4a1a8586` — `Update editor and improve responsive alignment` (+1241/-1277)

### 1.2 Baseline Test Results
- `node --version`: `v22.23.5`
- `node --test tests/pdf-pagination.test.js`: **3/3 passed**, 0 failed (123ms).
  - `moves page cuts before protected rows without losing canvas content` — ok
  - `rejects a protected row taller than one page instead of splitting it` — ok
  - `protects the section heading together with its first row` — ok
- `tests/modifiers.test.html` via Playwright Chromium (external CDNs aborted so page loads locally): **`PASS`**.

### 1.3 Complete Existing Feature Catalog (`index.html`)

| Category | Feature | Lines | Implementation Notes |
|---|---|---|---|
| **Composition Metadata** | Title, Raga, Taal dropdown, Laya/Tempo, Composer/Artist | 458–489, 758–776, 1121–1125 | Inputs bind via `oninput="updateMeta(...)"` (`title`, `raga`, `laya`, `composer`); `#metaTaal` binds via `onchange="handleTaalChange(this.value)"`. |
| **Taal Presets** | 8 Hindustani taals in `TAALS` | 608–617 | `teentaal` (16), `ektaal` (12), `jhaptaal` (10), `rupak` (7), `dadra` (6), `keherwa` (8), `deepchandi` (14), `bhajani` (8). Note `keherwa` and `bhajani` have identical vibhags `[0, 4]` and symbols `{0:'X', 4:'0'}`. `rupak` uses `{0:'0', 3:'1', 5:'2'}`. |
| **Sections** | Dynamic sections with editable title, add/delete | 495–511, 1131–1177, 1282–1291 | Preset buttons: `स्थायी (Sthayi)`, `अंतरा (Antara)`, `संचारी (Sanchari)`, `आभोग (Abhog)`, `तान / आलाप (Taan / Alaap)`. Cannot delete last remaining section (toast warning). |
| **Avartans (Rows)** | Strict 4-row Bhatkhande beat grid | 66–159, 1179–1274 | Row 1: Matra number (`.cell-num`, 1-indexed). Row 2: Swara (`.cell-swara`, `contentEditable`). Row 3: Lyric (`.cell-lyric`, `contentEditable`, `·` CSS placeholder when empty). Row 4: Taal symbol (`.cell-symbol`). Thick `2px` left border on `.vibhag-start`. Add line button & hover-only delete line (`×`) button (min 1 line per section). |
| **Script Toggle** | Devanagari / Roman keypad toggle | 400–402, 619–620, 791–795, 800–817 | `SWARAS_DEVA = ['सा','रे','ग','म','प','ध','नि']`, `SWARAS_ROMAN = ['Sa','Re','Ga','Ma','Pa','Dha','Ni']`. Button label `अ / A` never visually updates to indicate active mode. |
| **Virtual Keypad** | Floating bottom dock with swaras, modifiers, symbols, clear cell | 515–568, 800–1102 | Fixed dock (`z-40`) with safe-area padding (`env(safe-area-inset-bottom)`), `Avagraha (ऽ)`, `Dash/Rest (-)`, `Clear Cell`, and horizontal scroll. |
| **Swara Modifiers** | Komal, Tivra, Taar, Mandra (selection wrap + pending next-note mode) | 161–215, 275–285, 524–535, 900–1096 | Supports stacking via nested `<span>` classes: `.komal`, `.tivra`, `.dot-above` (legacy alias `.taar`), `.dot-below` (legacy alias `.mandra`). Pending modifiers tracked in `Set` (`pendingModifiers`) with `aria-pressed` styling. Supports `beforeinput` (Roman/direct typing) and `compositionstart`/`compositionend` (IME). |
| **Notation Articulations** | Group (अर्धचंद्र), Meend (मींड), Kan (कण grace note) | 217–255, 543–566, 819–887 | `.swara-group` (bottom curved border arc), `.swara-meend` (top curved border arc), `.swara-kan` (inline superscript grace note via collapsible `#kanPickerBar`). Empty cell click inserts placeholder `'ग म'`/`'Ga Ma'` or `'ग रे'`/`'Ga Re'`. |
| **Undo / Redo** | Snapshot stack capped at 50 entries | 426–427, 650–651, 688–720, 1536–1545 | Full JSON snapshot array `historyStack`. Deduplicates identical consecutive snapshots. |
| **Auto-Save** | `localStorage` persistence | 389–391, 621, 661–686 | Key: `'swarlipi_studio_v3_autosave'`. Updates `#autoSaveBadge` to `'Saved locally'` then `'Auto-saved'` after 1200ms. |
| **Project Save / Open** | `.swarlipi` JSON download & upload | 435–444, 746–755, 1296–1330 | `New` opens confirmation modal (`#newConfirmModal`). `Save` downloads `<safeName>.swarlipi`. `Open` uses hidden `<input type="file" accept=".swarlipi">`. |
| **PDF & Print Export** | Direct multi-page Landscape A4 PDF + `@media print` | 257–268, 296–373, 447–449, 1335–1456 | Uses `html2pdf.js` 0.10.1 (`html2canvas` scale 2, JPEG quality 0.98, jsPDF A4 landscape, margins `[10, 10, 14, 10]` mm). Custom row/header pagination helpers `getPdfProtectedAreas` & `getPdfPageRanges`. Footer: `'Swarlipi Studio'` left, `'Page i of N'` right. |
| **Tanpura / Shruti Drone** | Web Audio API 3-oscillator drone | 405–423, 1459–1534 | Ratios `[1, 1.5, 2]` (Sa-Pa-Sa); `sawtooth` (Sa, high Sa) + `triangle` (Pa) through 620 Hz lowpass filter. Ramp to gain `0.08` over `0.8s`. Dropdown has 11 pitches (`C` 130.81 Hz to `A#` 233.08 Hz; **missing `B`**). Live pitch switching while playing. |
| **Modals & Toasts** | New confirm modal, Keyboard Shortcuts modal, toast bar | 430, 570–602, 725–744 | Fixed overlays, hidden/shown via Tailwind `hidden`/`flex` classes. Toast slides in at `top-20 right-4` for 2400ms. |
| **PWA Metadata** | Apple/Android meta tags & inline manifest | 8–14 | `data:application/manifest+json` inline manifest with `display: standalone`, `background_color: #faf6f0`, `theme_color: #7a1f2d`, `start_url: "."`. No icons, no service worker. |

### 1.4 Verification of Bugs from `ORIGINAL_REQUEST.md`

#### High Severity

| # | Bug | Status | Exact Location & Evidence |
|---|---|---|---|
| **1** | **Stored/Reflected XSS & unvalidated project files** | **VERIFIED (LIVE)** | `index.html:1204` (`swaraDiv.innerHTML = av.swaras[b] || '';`), `index.html:1307-1330` (`openProjectFile` only checks `loaded && Array.isArray(loaded.sections)` before `state = loaded; ... pushHistory(); render();`), `index.html:661-673` (`loadAutoSave` has zero HTML sanitization). **Playwright probe:** injecting `'<img src=x onerror="window.__xss_hit=true">'` into `av.swaras[0]` and calling `render()` yielded `{'xssExecuted': True}`. Malformed files missing `avartans`, `swaras`, or `lyrics` overwrite `state` and `localStorage` via `pushHistory()` before crashing inside `render()` (lines 1180, 1204, 1231). |
| **2** | **Caret lands in outer span when typing with multiple pending modifiers** | **VERIFIED (WITH CHROMIUM NUANCE)** | `makeModifiedSwara` (`index.html:906-915`) nests spans in `pendingModifiers` insertion order (`dot-above > komal`). Both `handleSwaraBeforeInput` (`index.html:990-991`) and `finishSwaraComposition` (`index.html:1036-1037`) execute `range.selectNodeContents(note); range.collapse(false);`. **Playwright probe:** after typing `'R'` with `komal + taar`, `afterR_html` is `'<span class="dot-above"><span class="komal">R</span></span>'` and **`afterR_caret_parent` is `'dot-above'` (outer span, NOT `'komal'`)**. Nuance: in headless Chromium, `execCommand('insertText', false, 'e')` stepped back into `<span class="komal">` yielding `'<span class="dot-above"><span class="komal">Re</span></span>'` (which is why `tests/modifiers.test.html` reports `PASS` in Chromium), whereas engines or DOM paths that insert strictly at the Range position will drop `'e'` outside `.komal`. Also verified `typingModifierSpan` is never cleared in `selectionchange` (lines 1060–1064) or `render()` (lines 1118–1120). |
| **3** | **`Ctrl+Shift+Z` / `Cmd+Shift+Z` runs Undo instead of Redo; global Undo hijacks cell editing** | **VERIFIED (LIVE)** | `index.html:1537-1545`: checks `(e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z'` with no `!e.shiftKey` guard. **Playwright probes:** (a) Dispatching `Ctrl+Shift+Z` at `historyIndex=0` with redo entry at index `1` left `{'index': 0, 'swara': ''}` instead of redoing; (b) Typing `'सा रे'` -> blur (committed at index 1) -> focus -> typing `'सा रे ग म'` (`input` only calls `saveAutoSave()` at line 1223, not `pushHistory()`) -> pressing `Ctrl+Z` discarded both uncommitted `'सा रे ग म'` AND committed `'सा रे'`, landing at `{'swaraAfterCtrlZ': '', 'historyIndex': 0}`. |
| **4** | **Tanpura stop race condition & missing `B` note** | **VERIFIED (STATIC + LIVE)** | `stopTanpura` (`index.html:1512-1525`) closes over the module-level `tanpuraOscs` array inside `setTimeout(..., 320)`. Toggling OFF then ON within 320ms causes the stale timeout to call `osc.stop(); osc.disconnect()` on the **new** oscillators while leaving the old oscillators playing indefinitely. `tanpuraGain` is never disconnected in `stopTanpura`. `#tanpuraKey` (`index.html:410-422`) has **11 options** (`C` 130.81 to `A#` 233.08), **`hasB: False`** (omits `B` / 246.94 Hz). |

#### Medium Severity

| # | Bug | Status | Exact Location & Evidence |
|---|---|---|---|
| **5** | **`insertKanNote` & `applyNotationWrap` miss `field === 'swaras'`, `isConnected`, and full range checks** | **VERIFIED (LIVE)** | `insertKanNote` (`index.html:832-860`) and `applyNotationWrap` (`index.html:862-887`) check only `!selectedCell || !selectedCell.el` and `el.contains(sel.anchorNode)` (unlike `insertSwara` at lines 918, 930). **Playwright probe on `.cell-lyric` containing `'शब्द'`:** `insertKanNote('प')` produced DOM `'<span class="swara-kan">प</span>शब्द'` while `state` saved `'पशब्द'`; `applyNotationWrap('swara-group')` wrapped DOM into `'<span class="swara-group"><span class="swara-kan">प</span>शब्द</span>'` while `state` stayed `'पशब्द'`. |
| **6** | **Duplicate modifier wrapping & click-order-dependent vertical mark order** | **VERIFIED (LIVE)** | `applyModifier` (`index.html:1078-1089`) unconditionally wraps selection in a new `<span>`. CSS (`index.html:198-201`) sets `.tivra .dot-above::before, .dot-above .tivra::before { top: -1.2em; }`. **Playwright probe:** double-applying `komal` produced `'<span class="komal"><span class="komal">म</span></span>'`. Applying `tivra → taar` gave `tivra` `-8.1328px` / `taar` `-13.248px`; applying `taar → tivra` flipped them to `tivra` `-14.352px` / `taar` `-6.8448px`. |
| **7** | **Metadata & section title edits skip undo history** | **VERIFIED** | `updateMeta` (`index.html:769-772`) and `titleInput` handler (`index.html:1143-1146`) only call `saveAutoSave()`, not `pushHistory()`. Undoing any subsequent cell edit reverts `state` to an older snapshot without those title/metadata changes. |
| **8** | **No `paste` sanitization in `contentEditable` cells** | **VERIFIED** | No `paste` event listeners exist anywhere in `index.html` (lines 1201–1243 attach only `focus`, `beforeinput`, `compositionstart`, `compositionend`, `input`, `blur`). Pasting rich HTML injects arbitrary markup/styles into `.cell-swara` (and persists into `state.sections[].avartans[].swaras[]` + `localStorage`). |
| **9** | **PDF export & download edge cases** | **VERIFIED** | (a) `.avartan-wrapper` has `overflow-x-auto` (`line 1182`) and `.avartan-grid` has `min-w-[660px]` (`line 1185`), clipping horizontally on narrow/mobile PDF renders. (b) `getPdfPageRanges` (`line 1356`) computes `canvas.width / Math.ceil(containerWidth)` instead of `canvas.width / containerWidth` (Node check: for `canvas.width=1000, containerWidth=999.1`, scale is `1` vs exact `1.00090081`; over a 5,000px canvas that drifts ~4.5px). (c) `exportToPDF` (`line 1426`) calls `makePageCanvas(ranges[0])` without checking `ranges.length > 0` (Node check: `getPdfPageRanges({width:100, height:0}, 100, 1, [])` returns `[]`). `makePageCanvas` (`lines 1417-1424`) never fills `#ffffff` before JPEG encoding (`line 1431`). (d) `saveProjectFile` (`line 1303`) revokes the object URL synchronously right after `a.click()`. (e) `safeName` (`lines 1299, 1396`) produces `'.swarlipi'` for `'   '` and `'Raag_Yaman_/_Bandish:_1*.swarlipi'` (retains illegal path characters) — verified in Node. |
| **10** | **Silent truncation when changing Taal** | **VERIFIED (LIVE)** | `handleTaalChange` (`index.html:774-789`) slices `av.swaras` and `av.lyrics` to `targetBeats` without warning or mentioning Undo. **Playwright probe:** note `'नि'` at beat 16 of Teentaal dropped silently when switching to Dadra (`beats: 6`, toast: `'Switched to Dadra (6 Matras)'`). |

#### Low Severity & Polish (from `ORIGINAL_REQUEST.md`)

- **Overlapping timers:** `showToast` (`lines 725-732`) and `saveAutoSave` (`lines 675-686`) never clear previous `setTimeout` IDs.
- **Accessibility & touch UX:**
  - `<html lang="hi">` (`line 2`) wraps a primarily English UI.
  - Modals `#newConfirmModal` (`line 571`) and `#shortcutsModal` (`line 583`) lack `role="dialog"`, `aria-modal="true"`, Escape-key handling, and backdrop click-to-close.
  - Metadata `<label>` elements (`lines 470, 475, 480, 485`) lack `for` attributes.
  - Icon-only buttons (`↩` line 426, `↪` line 427, `⌨️` line 430, `×` line 587, `×` line 565, `×` line 1259) lack `aria-label`.
  - `contentEditable` cells (`lines 1201-1203, 1228-1230`) lack `role="textbox"` and beat-specific `aria-label`.
  - `delLineBtn` (`line 1261`) uses `opacity-0 group-hover:opacity-100` (hidden on touch and keyboard focus — lacks `focus:opacity-100`).
  - Shortcuts modal (`line 590`) claims `Tab / Shift+Tab` moves between beats, though it also tabs through lyric cells, section title inputs, and delete-line buttons.
- **Unpinned CDNs & PWA claim:** `cdn.tailwindcss.com` (`line 17`) and `html2pdf.js` 0.10.1 (`line 20`) lack SRI hashes; inline `data:` manifest (`line 14`) has no icons or service worker.
- **IME timing:** `compositionend` (`lines 1216-1219`) defers `finishSwaraComposition` with `setTimeout(..., 0)`, keeping `composingSwara = true` briefly during rapid input.
- **Docs/notation notes:**
  - `README.md:13` mentions `०` for Khali while `TAALS` (`lines 609-616`) uses ASCII `'0'`.
  - `README.md:30` still references renaming `swarlipi_editor.html`.
  - `rupak` (`line 612`) uses `{ 0: '0', 3: '1', 5: '2' }` (confirm with music expert whether `0 / 2 / 3` or `0 / 1 / 2` is standard Bhatkhande preference).
- **Test fragility & gaps:** `tests/pdf-pagination.test.js:8-9` slices `index.html` by exact whitespace (`'    function getPdfProtectedAreas('` / `'    async function exportToPDF()'`); `tests/modifiers.test.html` lacks CI runner and doesn't cover Kan/Group/Meend on lyric cells, paste handling, project-file validation, or asserting caret lands inside innermost span before 2nd character.

### 1.5 Additional Bugs & Risks Discovered (NOT in `ORIGINAL_REQUEST.md`)

| ID | Severity | Issue | Exact Location & Verified Evidence |
|---|---|---|---|
| **A1** | **High** | **Flexbox `display: flex` on `contentEditable` `.cell-swara` collapses regular spaces between adjacent modifier spans to `0px`** | `index.html:110-124`. CSS Flexbox discards whitespace-only text nodes between flex items. **Playwright probe:** `<span class="komal">रे</span> <span class="komal">ग</span>` renders with **`regularSpaceGapPx: 0`**, whereas `\u00a0` renders **`nbspGapPx: 5.13`**. Making a `contentEditable` element `display: flex` also degrades caret placement and multi-line editing across browsers. |
| **A2** | **High** | **Hard runtime dependency on `cdn.tailwindcss.com` breaks app offline** | `index.html:17, 20`. **Playwright offline probe:** aborting external requests gives `hasTailwind: False, hasHtml2Pdf: False`, stripping all layout/toolbar/modal CSS despite PWA meta tags claiming installability. |
| **A3** | **High** | **`TAALS` plain-object lookup vulnerable to prototype keys + crash in `confirmNewSheet()` on unknown `taal`** | `index.html:632, 747, 775, 1127, 1283`. **Node probe:** `TAALS['toString'] \|\| TAALS.teentaal` returns `Function` (`beats: undefined`). **Playwright probe:** with `state.taal = 'bogus'`, `#metaTaal.value` renders `''` (empty) and `confirmNewSheet()` throws `TypeError: Cannot read properties of undefined (reading 'beats')`. |
| **A4** | **Medium** | **Pending modifier lights up and leaks when clicked while focused in a lyric cell** | `index.html:1067, 1091-1093`. `el` becomes `null` when `selectedCell.field !== 'swaras'`, yet the `else` branch still toggles `pendingModifiers` and sets `aria-pressed="true"`. **Playwright probe:** `{'ariaPressedWhileInLyric': 'true', 'leakedOntoNextSwara': '<span class="komal">सा</span>&nbsp;'}`. |
| **A5** | **Medium** | **`openProjectFile` allows empty `sections: []`, missing `script`, and silently discards unsaved work** | `index.html:1314-1319` vs `loadAutoSave:666`. `openProjectFile` does not require `sections.length > 0` or default `state.script` (if `script` is `undefined`, `state.script === 'deva'` is `false` at line 802 so keypad silently flips to Roman!). Also overwrites current composition with no confirmation modal, and `catch (e)` at line 1324 silently swallows errors. |
| **A6** | **Medium** | **`delLineBtn` (`-right-1 -top-1`) clipped by `.avartan-wrapper` `overflow-x-auto`** | `index.html:1182, 1261`. Per CSS spec, `overflow-x: auto` forces `overflow-y: auto`, clipping negative-positioned child elements (`-top-1`, `-right-1`, 4px each edge) when Tailwind is active. |
| **A7** | **Medium** | **`@media print` misses 4 cleanups that `.pdf-export-mode` performs** | `index.html:354-373` vs `309-352`. Native Print (`Ctrl+P`) still prints: (1) `·` dots in empty lyric cells, (2) `.beat-cell.selected` highlight box, (3) `<input>`/`<select>` borders & dropdown arrows, and (4) `<main>` `pb-48` bottom padding + `overflow-x-auto` / `min-w-[660px]`. |
| **A8** | **Medium** | **`exportToPDF` does not wait for `document.fonts.ready` & `<input>` metadata clips long text** | `index.html:460, 471, 481, 486, 1408-1415`. If `Noto Sans Devanagari` has not finished loading, `html2canvas` rasterizes fallback/tofu glyphs. Long composition titles/raga/composer inside `<input type="text">` horizontally truncate in PDF and print. Also `html2canvas` rounding of `page.height * pageSize.inner.width / page.width` can slightly encroach on footer (`y = pageHeight - 6`, bottom margin `14`). |
| **A9** | **Medium** | **`Group` / `Meend` / `Kan` / `ऽ` / `-` buttons lack `onpointerdown="rememberSwaraSelection()"`** | `index.html:536-551`. Unlike the 4 modifier buttons (`lines 524-533`), these buttons don't save selection on pointerdown (commit `09845864` fixed only the 4 modifier buttons). On browsers that shift focus/collapse selection on mouse/touch click, `applyNotationWrap` falls through to wrapping the **entire cell** instead of the selection. (Note: programmatic `btn.focus(); btn.click()` preserved selection in headless Chromium — needs real pointer event testing across Safari/Firefox.) |
| **A10** | **Medium** | **`composingSwara` can get stuck `true` permanently** | `index.html:656, 1118-1120, 1215-1219`. Neither `render()` nor `focus`/`blur` resets `composingSwara = false` or `typingModifierSpan = null`. If a composition is cancelled or `render()` interrupts it, `handleSwaraBeforeInput` (`line 952`) is disabled until reload. |
| **A11** | **Medium** | **Undo button vs `Ctrl+Z` behave inconsistently; `Enter` creates `<div>`/`<br>` in single-line cells** | Clicking Undo button blurs cell first (committing edit to history, then undoing that edit), whereas `Ctrl+Z` does not blur. Pressing `Enter` inside `contentEditable` bypasses `beforeinput` (`inputType` is `insertParagraph`/`insertLineBreak`), injecting `<br>`/`<div>` into `.cell-swara` and `.cell-lyric` (breaking row height and desyncing `.cell-lyric` DOM vs `textContent` state). |
| **A12** | **Medium** | **Tanpura audio leaks old `GainNode`, fails to guard double-start, ignores `audioCtx.resume()` promise, lacks persistence & drone options** | `index.html:1474-1534`. Calling `startTanpura()` while active orphans old oscillators; `tanpuraGain` is never disconnected; selected pitch isn't persisted in `state`/`localStorage`; `updateTanpuraPitch()` doesn't guard against stale `tanpuraOscs`. Musically, ratios `[1, 1.5, 2]` (Sa-Pa-Sa) offer no Ma or Ni string option (essential for ragas without Pa such as Malkauns/Marwa). |
| **A13** | **Medium** | **`saveAutoSave()` fails silently with misleading `Auto-saved` badge on storage quota/disabled errors** | `index.html:675-686`. Private browsing or quota errors only `console.warn`; badge keeps showing `Auto-saved`. Also writes synchronously on every `input` event without debounce. |
| **A14** | **Low** | **Hidden `<input type="file">` breaks keyboard access for `Open`, and `accept=".swarlipi"` blocks mobile pickers** | `index.html:441-444`. `class="hidden"` (`display: none`) removes it from tab order; iOS/Android often grey out custom `.swarlipi` extensions unless `application/json,.json` is included. |
| **A15** | **Low** | **`#btnScript`, `#btnTanpura`, `#btnKan`, `#toast`, `#tanpuraKey`, `#metaTitle`, section `titleInput` lack ARIA/state polish** | `#btnScript` (`line 400`) gives no active script indicator or `aria-label`; `#btnTanpura` (`line 406`) lacks `aria-pressed`; `#btnKan` (`line 549`) lacks `aria-expanded`; `#toast` (`line 602`) lacks `role="status" aria-live="polite"`; `#tanpuraKey` (`line 410`) and `#metaTitle` (`line 460`) and section `titleInput` (`line 1139`) lack accessible labels; keypad dock (`line 516`) lacks `role="toolbar"`. |
| **A16** | **Low** | **`#toast` overlaps wrapped sticky header on mobile** | `index.html:379, 602`. Header wraps to 2–3 rows on narrow screens (>80px), colliding with `#toast` positioned at `top-20 right-4`. |
| **A17** | **Low** | **`insertKanNote` overwrites selected main swara instead of inserting grace note before it** | `index.html:846-848`. When text is selected, `span.textContent = range.toString().trim() || swara; range.deleteContents();` deletes the selected text and strips any inner modifiers instead of prepending the Kan note. |
| **A18** | **Low** | **`handleSwaraBeforeInput` wraps trailing punctuation into modifier span & uses deprecated `execCommand` + `\u00a0`** | `index.html:896, 937, 961, 976, 978, 984`. Regex `/^(\S+)([\s\S]*)$/u` pulls `,`, `-`, `)`, `|` inside modifier spans. `document.execCommand('insertText')` is deprecated. `\u00a0` leaks into saved content (forced by Flexbox bug A1). Also fixed `height: 54px` (`line 111`) with `.avartan-grid { overflow: hidden }` (`line 71`) can clip stacked `tivra + taar + swara-meend` or wrapped notes. |

### 1.6 Exact `.swarlipi` JSON Schema (Backward Compatibility Reference)

Produced by `createBlankState` (`index.html:631-647`), `createEmptyAvartan` (`lines 624-629`), and `saveProjectFile` (`line 1297`):

```json
{
  "title": "",
  "raga": "",
  "taal": "teentaal",
  "laya": "",
  "composer": "",
  "script": "deva",
  "sections": [
    {
      "title": "स्थायी (Sthayi)",
      "avartans": [
        {
          "swaras": ["", "", "... (length === TAALS[taal].beats)"],
          "lyrics": ["", "", "... (length === TAALS[taal].beats)"]
        }
      ]
    }
  ]
}
```

- **Top-level fields:**
  - `title`: `string` (default `""`)
  - `raga`: `string` (default `""`)
  - `taal`: `"teentaal" | "ektaal" | "jhaptaal" | "rupak" | "dadra" | "keherwa" | "deepchandi" | "bhajani"` (default `"teentaal"`)
  - `laya`: `string` (default `""`)
  - `composer`: `string` (default `""`)
  - `script`: `"deva" | "roman"` (default `"deva"`)
  - `sections`: `Section[]` (non-empty array in valid files)
- **Section object:**
  - `title`: `string` (e.g. `"स्थायी (Sthayi)"`)
  - `avartans`: `Avartan[]` (non-empty array in valid files)
- **Avartan object:**
  - `swaras`: `string[]` — length matches `TAALS[taal].beats`. **Legacy serialized format stores raw HTML strings** containing only these semantic inline spans:
    - `<span class="komal">...</span>`
    - `<span class="tivra">...</span>`
    - `<span class="dot-above">...</span>` (and **legacy alias** `<span class="taar">...</span>`, see `index.html:184` & `tests/modifiers.test.html:160`)
    - `<span class="dot-below">...</span>` (and **legacy alias** `<span class="mandra">...</span>`, see `index.html:203` & `tests/modifiers.test.html:160`)
    - `<span class="swara-group">...</span>`
    - `<span class="swara-meend">...</span>`
    - `<span class="swara-kan">...</span>`
    - Plain text nodes (Devanagari/Roman swaras, `ऽ`, `-`, spaces / `\u00a0`)
  - `lyrics`: `string[]` — plain text strings, length matches `TAALS[taal].beats`.
- **Backward-compatibility migration note:** The redesigned app should parse legacy v1 `.swarlipi` files (and `localStorage` key `'swarlipi_studio_v3_autosave'`) using a strict DOM/allowlist parser (NOT `innerHTML` injection!) that converts only those exact classes (`komal`, `tivra`, `dot-above`/`taar`, `dot-below`/`mandra`, `swara-group`, `swara-meend`, `swara-kan`) into a structured, XSS-free AST/data model, strips all unknown tags/attributes/scripts, normalizes `\u00a0` to regular spaces, validates `taal` via `Object.hasOwn`, defaults `script` to `'deva'`, and pads/validates `sections`/`avartans`/`swaras`/`lyrics` lengths safely.

---

## 2. Logic Chain

1. **Security & Data Integrity (Critical):** Because `swaras[b]` is persisted as raw HTML and assigned directly to `innerHTML` (`1204`) with near-zero validation in `openProjectFile` (`1314`) and `loadAutoSave` (`666`), any untrusted `.swarlipi` file or poisoned `localStorage` achieves arbitrary JS execution (verified live). Moving to a **structured data model** (notes/modifiers/groups/meend/kan as typed JSON objects, with a strict allowlist importer for legacy `.swarlipi` HTML) eliminates XSS, fixes Bug #5 (DOM/state desync), Bug #6 (duplicate nested modifiers & click-order flipping), Bug #8 (paste sanitization), and Bug A1 (Flexbox space collapse) **by design**.
2. **State & Editing Architecture:** The current `contentEditable` + `display: flex` + global `window.getSelection()` + raw `innerHTML` coupling causes Bugs #2, #3, #5, #6, #8, #11, A1, A4, A9, A10, A11, A17, and A18. Separating the **data schema / undo command stack** from the **DOM view** (and fixing `display: block`/inline flow instead of `display: flex` inside editable cells) resolves the whole cluster cleanly and makes future features (playback, transposition, custom taals, notation import/export, etc.) straightforward.
3. **Offline/Production Readiness:** Relying on unpinned `cdn.tailwindcss.com` and `html2pdf.js` (`17`, `20`) breaks offline usage (`hasTailwind: False` probe) and prevents reliable bundling, SRI, or CI testing. A proper build/module setup (bundled CSS/assets + pinned dependencies + clean native unit/E2E tests) removes both the offline failure (A2) and brittle string-slicing tests (`tests/pdf-pagination.test.js:8-9`).
4. **Notation Domain Conflict to Reconcile:** `tests/modifiers.test.html` explicitly asserts that all 15 modifier combinations work — including musically invalid ones (`komal + tivra`, `taar + mandra`) — and `rupak` uses `0 / 1 / 2` instead of `0 / 2 / 3`. Our music-expert subagent should explicitly adjudicate canonical Hindustani notation rules before redesigning modifier constraints and taal presets.

---

## 3. Caveats

- **Read-only audit:** No repository files were modified.
- **Browser probe scope:** Playwright ran headless Chromium with external CDN requests aborted (`route.abort()`). Therefore:
  - Tailwind utility classes did not apply in the offline probe (so `delLineBtn` clipping observation A6 is verified from CSS spec + exact line `1182`/`1261` rather than rendered Tailwind bounding boxes).
  - Real `pdf` generation via `html2pdf.js` was not executed end-to-end because `cdnjs` was blocked (pagination helpers were tested directly in Node).
  - Real pointer events in Firefox/Safari/iOS WebKit were not tested; specifically, Bug #2's multi-char Roman typing nuance and A9's `Group`/`Meend` focus-loss behavior should be verified across WebKit/Gecko as well as Chromium.
- **Historical `html2canvas` rendering caveat:** `text-underline-offset` (`line 164`), `text-decoration-thickness` (`line 165`), and Devanagari conjunct shaping inside `html2canvas` 1.4.x are known risk areas — flagged for browser PDF verification during redesign.

---

## 4. Conclusion

Every single bug listed in `ORIGINAL_REQUEST.md` (High #1–4, Medium #5–10, and Low items) is **real and confirmed** against exact lines of `index.html`, `README.md`, and `tests/*`, with the single factual nuance that Bug #2's outer-span caret bug currently passes `tests/modifiers.test.html` in Chromium despite leaving the caret inside `.dot-above`. Additionally, **18 new bugs/risks (A1–A18)** were identified and verified.

Because the core defects stem from the monolithic single-file architecture (raw `innerHTML` state, `display: flex` on `contentEditable`, global mutable selection/history/audio state, runtime CDN dependencies, and brittle string-sliced tests), a **clean, modular redesign** with a **typed structured notation model + strict legacy `.swarlipi` importer + bundled build + real automated tests** is strongly justified to meet the user's goals of bug-free production quality and future extensibility.

---

## 5. Verification Method

1. **Baseline Node test:**
   ```bash
   cd /home/antigravity/Adityatandp/Swarlipi-Studio && node --test tests/pdf-pagination.test.js
   ```
   Expected: `3/3 pass`.
2. **Exact source inspection:** Inspect `index.html` at the cited lines (e.g., `110-124`, `198-201`, `410-422`, `608-617`, `661-686`, `746-789`, `832-887`, `906-1096`, `1118-1280`, `1296-1456`, `1459-1545`), `README.md` lines `13` and `30`, `tests/pdf-pagination.test.js` lines `8-12`, and `tests/modifiers.test.html` lines `61-163`.
3. **Browser repro:** Run a local HTTP server in `/home/antigravity/Adityatandp/Swarlipi-Studio` and open `tests/modifiers.test.html` (or execute the Playwright script logged in this audit) to observe `modifiers.test.html: PASS`, `xssExecuted: True`, `afterR_caret_parent: 'dot-above'`, `regularSpaceGapPx: 0`, `ariaPressedWhileInLyric: 'true'`, flipped `tivra`/`taar` vertical offsets, `Ctrl+Shift+Z` failure, and `confirmNewSheet()` crash on `taal: 'bogus'`.
4. **Invalidation conditions:** Any commit after `cec8cf22` changing `index.html`, `README.md`, or `tests/*` invalidates exact line references and requires re-verification.

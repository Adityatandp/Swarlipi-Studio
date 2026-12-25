# Reviewer 1 Handoff — M5 Verification Wave (Swarlipi-Studio)

**Type:** Hard Handoff (Full Verification & Architecture/Correctness Review Complete)  
**Agent:** `reviewer_m5_1` (Reviewer + Adversarial Critic)  
**Timestamp:** 2026-12-25T13:55:00Z  
**Repository:** `/home/antigravity/Adityatandp/Swarlipi-Studio`  
**Verdict:** **`REQUEST_CHANGES`**  
**Integrity Check:** **PASS** — Zero integrity violations detected (no hardcoded test outputs, no facade/dummy implementations, no cheating shortcuts, no fabricated logs).

---

## 1. Observation

### 1.1 Independent Command Results
All commands were executed independently in `/home/antigravity/Adityatandp/Swarlipi-Studio`:

| Command | Result | Details |
|---|---|---|
| `npm run typecheck` | **PASS** (exit `0`) | `tsc --noEmit`, 0 errors |
| `npm run lint` | **PASS** (exit `0`) | `eslint src tests`, 0 errors/warnings |
| `npm test` | **PASS** (exit `0`) | `vitest run` v5.1.2: **10/10 files, 59/59 tests** (11.14s) |
| `npm run build` | **PASS** (exit `0`) | `vite v8.4.6` built in `1.09s` (`271 modules transformed`) |
| `npm run format` | **PASS** (exit `0`) | `prettier --check`: `All matched files use Prettier code style!` |
| `node --check dist/sw.js` | **PASS** (exit `0`) | `OK: dist/sw.js` |
| `npm run test:e2e` (initial attempt) | **FAIL** (exit `1`) | Blocked by Vite 8 `vite:command-lock`: `Found another Vite preview process for this project at http://127.0.0.1:4179/ (PID 24643). Pass --bypass-lock to bypass this check.` |
| `npm run test:e2e` (against `vite preview --port 4173 --strictPort --host 127.0.0.1 --bypass-lock`) | **FAIL** (exit `1`) | **21 passed, 27 failed (6.4m)** across 48 tests |

*(Our own preview server on port `4173` was cleanly terminated after verification; PID `24643` on port `4179` was untouched. `git status --short` confirmed zero edits to the working tree.)*

### 1.2 Build, Lazy Chunks, CDN, Security & Architecture Audits
- **`dist/assets/` bundle sizes:**
  - `dist/index.html`: `1.22 kB` (gzip `0.55 kB`)
  - `dist/assets/index-CxI__ldy.css`: `35.97 kB` (gzip `7.20 kB`)
  - `dist/assets/index-WKyvfeqM.js`: `148.56 kB` (gzip `42.29 kB`)
  - `dist/assets/html2canvas-pro.esm-1DGzgF8d.js`: `225.51 kB` (gzip `71.13 kB`) [separate lazy chunk]
  - `dist/assets/jspdf.es.min-Bwvs5gNY.js`: `399.38 kB` (gzip `129.54 kB`) [separate lazy chunk]
  - Transitive jsPDF lazy chunks: `html2canvas-BUaFRePG.js` (`198.52 kB`), `purify.es-tjoRqKlB.js` (`32.05 kB`), `index.es-HOmZTLGv.js` (`160.33 kB`)
  - Self-hosted Inter & Noto Sans Devanagari `.woff`/`.woff2` bundled locally.
- **Lazy chunk verification** (`grep -oE '.{0,45}(html2canvas|jspdf|jsPDF).{0,45}' dist/assets/index-*.js`):
  - Initial bundle contains **only** dynamic `import('./html2canvas-pro.esm-1DGzgF8d.js')`, dynamic `import('./jspdf.es.min-Bwvs5gNY.js')`, and plugin description strings.
- **Zero external CDN URLs** (`grep -nE 'https?://|cdn\.' dist/index.html`): `OK: zero external URLs`.
- **Zero executable dangerous DOM sinks** (`grep -rnE 'innerHTML|outerHTML|insertAdjacentHTML|document\.write|\beval\(|new Function|javascript:' src`):
  - Only 3 doc comment mentions: `src/editor/astRenderer.ts:117`, `src/ui/dom.ts:3`, `src/plugins/builtin-pdf/index.ts:60`.
- **Zero inline event handlers** (`grep -rnE 'on(click|change|input|keydown|pointerdown|load|error)=' index.html src public`): `None`.
- **`src/core` isolation**: Zero runtime UI/DOM imports except `new DOMParser()` in `src/core/io/v1HtmlToAst.ts:58` (and type-only `HTMLElement` parameter in `src/core/registries/uiRegistry.ts:9,14,19,24`).
- **`PluginContext` & 8 registries + `migrations`**: `src/core/plugins/types.ts` exposes `commands`, `symbols`, `taals`, `exporters`, `importers`, `audio`, `storage`, `ui`, `migrations`, `store`, `selection`, `events`, `toast()`. `PluginManager` (`src/core/plugins/pluginManager.ts`) supports idempotent activation, reverse-order disposal, and cleanup callbacks.
- **`dist/sw.js` precache manifest**: Injects `CACHE_VERSION = 'swarlipi-29b8b6c67faa'` and all 23 local assets including `.woff2` fonts, icons, manifest, JS, CSS.
- **Layout compliance**: `.agents/teamwork/` contains only agent metadata; repo layout matches `PROJECT.md` cleanly.

### 1.3 Confirmed Real Production Bugs (Verified via Live Chromium Probe in `mktemp -d`)

#### **[Critical] Bug R1 — `#kanPickerBar` is permanently visible on load (CSS `[hidden]` override)**
- **Where:** `src/styles/layout.css:708-717` (`.keypad-row { display: flex; }`) and missing `[hidden] { display: none !important; }` in `src/styles/base.css`. (Only `.meta-details[hidden]` was handled at `src/styles/layout.css:487`.)
- **Verbatim probe output:**
  `1. kanPickerBar: {"hasHidden":true,"display":"flex","height":40,"top":660.8125}`
- **What happens:** The Kan grace-note picker bar (`<div id="kanPickerBar" class="keypad-row kan-picker-bar" hidden>`) renders as `display: flex` even when `hidden` is set. Because it sits **first** inside `.keypad-dock-inner` (`src/ui/keypad.ts:227`), clicking the first visible "Komal" / "Tivra" / "Taar" / "Mandra" button hits `data-kan-mod="komal"` instead of `#btnMod_komal`. It also inflates the fixed bottom dock height by `40px+` on all viewports.
- **E2E impact:** Directly caused failures #5 (`tier1-features.spec.ts:291`), #6 (`tier1-features.spec.ts:331` — clicking `btnKan` *closed* the already-open bar!), #11 (`tier2-boundaries.spec.ts:224`), #12 (`tier2-boundaries.spec.ts:284`), #13 (`tier2-boundaries.spec.ts:314`), #14 (`tier2-boundaries.spec.ts:339`), #22 (`tier3-combinations.spec.ts:203`), #24 (`tier4-scenarios.spec.ts:165`), #26 (`tier4-scenarios.spec.ts:359`).
- **Fix direction:** Add `[hidden] { display: none !important; }` in `src/styles/base.css` (or `.keypad-row[hidden] { display: none; }` in `src/styles/layout.css`).

#### **[Critical] Bug R2 — Nested `.swara-note` span & swallowed space when typing space after inserting a modified swara**
- **Where:** `src/editor/cellController.ts:580-597` (`insertSwara`), `src/editor/cellController.ts:967-982` (`insertNodeAtSelection`), `src/editor/selection.ts:293-303` (`placeCaretAfter`).
- **Verbatim probe output (using `#btnMod_komal` directly to bypass R1):**
  `2. Space gap (using #btnMod_komal): {"count":2,"gap":-12.90625,"html":"<span class=\"swara-note\" data-alteration=\"komal\">रे <span class=\"swara-note\" data-alteration=\"komal\">ग</span></span>"}`
- **What happens:**
  1. Click `#btnMod_komal`, click keypad `रे` → `<span class="swara-note" data-alteration="komal">रे</span>` inserted, caret placed after span.
  2. Type `' '` (space) → Chromium places the space **inside** the trailing `<span class="swara-note">रे </span>` text node.
  3. Click `#btnMod_komal`, click keypad `ग` → `insertNodeAtSelection` inserts the second `<span class="swara-note">` **inside** the first `<span class="swara-note">`!
  4. Result: Nested `.swara-note` inside `.swara-note` (breaks the canonical flat-AST invariant!) and horizontal gap = **`-12.90625px`**.
- **Fix direction:** Ensure `insertNodeAtSelection` (and `insertSwara`) detects if the caret/range sits inside an existing `.swara-note` and splits/exits outside it before inserting a new `.swara-note` (and consider normalizing DOM after `insertSwara`, plus appending/placing caret in a text node strictly outside the span so typing `' '` never lands inside `.swara-note`).

#### **[Critical] Bug R3 — Offline reload after Service Worker activation renders a BLANK white screen (`#app` empty)**
- **Where:** `public/sw.js:62-64,73` (`caches.match(request)` without `{ ignoreVary: true }`) interacting with Vite's `<script type="module" crossorigin>` / `<link rel="stylesheet" crossorigin>` (`dist/index.html:23-24`) and server `Vary: Origin` header.
- **Verbatim probe output:**
  - `7a. SW state before offline: {"controlled":true,"regCount":1,"cacheKeys":["swarlipi-29b8b6c67faa"],"entryCount":23,...}`
  - `7c. After offline reload: {"title":"Swarlipi Studio — Hindustani Classical Notation Editor","lang":"en","appLen":0,"tbCount":0,"bodyText":""}`
  - `7d. Offline errors: ["CONSOLE: Failed to load resource: net::ERR_FAILED","CONSOLE: Failed to load resource: net::ERR_FAILED"]`
  - `FAILED REQUESTS`: `http://127.0.0.1:4173/assets/index-WKyvfeqM.js` and `http://127.0.0.1:4173/assets/index-CxI__ldy.css` (both sent with `Origin: http://127.0.0.1:4173`, while cached response has `vary: "Origin"` and `mode: "no-cors"`).
- **Fix direction:** Use `caches.match(request, { ignoreVary: true })` (and in navigation fallback `cache.match(..., { ignoreVary: true })`) in `public/sw.js`, and optionally precache with `new Request(asset, { credentials: 'same-origin' })`.

#### **[Major] Bug R4 — Mobile `390×844` chrome bloat (header `324px` + dock `172px` = 59% of screen) & `.toast` overlaps `.keypad-dock`**
- **Where:** `src/styles/layout.css:944-998` (mobile header wraps unchecked; `.toast-container` uses `bottom: calc(var(--dock-clearance-mobile) + env(safe-area-inset-bottom) - 12px);`).
- **Verbatim probe output:**
  `6. Mobile 390x844 rects: {"header":{"top":0,"bottom":324.09375,"height":324.09375},"toast":{"top":606.25,"bottom":676,"height":69.75,"text":"In Hindustani classical music, Sa (सा) is an achal..."},"dock":{"top":671.8125,"bottom":844,"height":172.1875},"toastOverlapsHeader":false,"toastOverlapsDock":true}`
- **What happens:**
  - Sticky top header wraps to **`324px`** height (38.4% of viewport) at `390×844`, and bottom dock is `172px` (inflated by R1 `#kanPickerBar`). Together they consume **`496px / 844px` (58.8%)** of the mobile screen!
  - Even with the real `.toast`, `toast.bottom = 676` overlaps `dock.top = 671.8125` by **`4.2px`** because line 987 subtracts `12px`.
- **Fix direction:** Make mobile header non-sticky or compact/collapsible (or horizontally scrollable control strip) so it stays `<= ~100–120px`; fix R1 so dock shrinks; set `.toast-container` `bottom` to `calc(var(--dock-height-mobile) + env(safe-area-inset-bottom) + 8px)` (or compute dynamically via `ResizeObserver` CSS var).

### 1.4 Additional Code / Adversarial Review Findings (Non-Blocking or Should-Fix)
- **[Major/Medium] `src/core/model/transliterate.ts:145-148`:** `TOKEN_TO_PITCH.get(token.toUpperCase())` ALWAYS returns `undefined` because `TOKEN_TO_PITCH` stores lowercase keys (`'s'..'n'`, lines 71–77). Fix: `TOKEN_TO_PITCH.get(token.toLowerCase())`.
- **[Medium] `src/editor/gridView.ts:464-483`:** When Split 8+8 view (`shouldSplit`) is enabled, `av.meendSpans` cross-beat SVG overlays are never rendered (even spans fully inside beats 0–7 or 8–15).
- **[Minor] `src/plugins/builtin-storage/index.ts:226-228` + `src/main.ts:342-350`:** `AutoSaveController` invokes `onStatus('error', 'Save failed', res.error)`, but the plugin drops the 3rd arg `errorMessage` and emits only `{ state, message: 'Save failed' }`, hiding `'Storage quota exceeded.'` from the status badge tooltip.
- **[Minor] `src/editor/cellController.ts:318-325`:** `findAdjacentInSameRow` uses `[data-field="${desc.field}"][contenteditable="true"]:not(.freeform-line)` — freeform lyric cells lack `.freeform-line`, so `Tab`/`ArrowRight` in a metered lyric row can jump into a freeform section's lyric cell.
- **[Minor] `src/core/model/validate.ts:566-573`:** `beats.length < expectedBeats` pads with a warning, whereas `beats.length > expectedBeats` passes silently up to `128`. Also shallow spreads of `annotations`/`extensions`/`section.meta`/`ornament.params`/`preferences` do not filter forbidden keys (`__proto__`, `constructor`, `prototype`).
- **[Minor] `src/core/state/store.ts:110-169`:** Every `cell:input` keystroke runs `cloneDocument` twice + `JSON.stringify(nextDoc)`. Acceptable for typical bandish sizes, but worth optimizing (structural sharing or debounced snapshot) for very large compositions.
- **[Minor] `src/ui/shortcuts.ts:113`:** Plugin command shortcuts display raw `Mod+S` / `Mod+O` / `Mod+P` while built-in rows display `Ctrl/Cmd + Z`. Unify formatting.
- **[Minor] `playwright.config.ts:42`:** Vite 8's `vite:command-lock` rejects concurrent `vite preview` instances on different ports unless `--bypass-lock` is passed.

### 1.5 Complete Classification of All 27 E2E Failures

| # | Test | Classification | Root Cause |
|---|---|---|---|
| 1 | `tier1:49` metadata | **Helper mismatch** | `helpers.ts:231` calls `.fill('C#')` on `<select id="metaKeySa">` (intentional dropdown) |
| 2 | `tier1:120` sections | **Helper mismatch** | `helpers.ts:256` regex `/delete\s*section\|remove\s*section/i` vs `"Delete Sthayi section"` |
| 3 | `tier1:167` lines | **Helper mismatch** | `helpers.ts:268` regex `/move\s*up/i` vs `"Move line 2 up in Sthayi"` |
| 4 | `tier1:252` script switch | **Helper mismatch** | `helpers.ts:195` regex `/^(Sa$\|roman(\s+full)?$)/i` vs `"Roman full script (Sa Re Ga Ma Pa Dha Ni)"` |
| 5 | `tier1:291` modifiers | **Real App Bug (R1)** | `#kanPickerBar` always visible → matched `data-kan-mod="komal"` before `#btnMod_komal` |
| 6 | `tier1:331` ornaments/Kan | **Real App Bug (R1) + Helper** | `#kanPickerBar` already open so `pickKanNote` closed it; plus `helpers.ts:724` lacks `.kan-picker-bar` |
| 7 | `tier1:476` save/open v2 | **Helper mismatch** | `helpers.ts:179` regex `/^save(\s+file\|\s+project\|\.swarlipi)?$/i` vs `"Save project file"`. Probe confirmed `#btnSave` downloads `swarlipi_composition.swarlipi`! |
| 8 | `tier1:568` Print/PDF controls | **Helper mismatch** | `helpers.ts:186` regex `/^print(\s*\/\s*pdf)?$/i` vs `"Print notation"` |
| 9 | `tier1:580` modals/shortcuts | **Spec regex mismatch** | Checks `/ctrl\+shift\+z\|cmd\+shift\+z/i` vs `"Ctrl/Cmd + Shift + Z"` |
| 10 | `tier2:126` Roman multi-char | **Helper mismatch** | Same `scriptRomanButton` mismatch as #4 |
| 11 | `tier2:224` stacked mods | **Real App Bug (R1)** | `komalButton` hit Kan's hidden-broken button |
| 12 | `tier2:284` space gap | **Real App Bug (R1 + R2)** | Hit R1 in test; live probe using `#btnMod_komal` directly reproduced **R2**: nested `.swara-note` & `gap = -12.9px`! |
| 13 | `tier2:314` validity hint | **Real App Bug (R1) + Helper** | Hit R1 on modifier button + `helpers.ts:341` `toastRegion` matched `#autoSaveBadge` (`role="status"`) in header |
| 14 | `tier2:339` lyric leak guard | **Real App Bug (R1) + Spec** | Hit R1; also spec waits for `.swara-note` when clean `ग` is plain text (no modifier leaked) |
| 15 | `tier2:372` paste sanitize | **Layout/UX (likely R1 dock)** | `focusCell` timed out on `scrollIntoViewIfNeeded` waiting for stability. Probe confirmed paste handler works cleanly (`{"html":"ग","xss":false}`). Re-verify after R1 fix! |
| 16 | `tier2:465` taal switch Cancel | **Spec regex mismatch** | `/cancel\|keep/i` matches both `"Cancel"` and `"Reflow (Keep All Notes)"` (strict-mode violation) |
| 17 | `tier2:492` filename sanitize | **Helper mismatch** | Same `saveButton` mismatch as #7 |
| 18 | `tier2:562` a11y + mobile `390×844` | **Helper + Real App Bug (R4)** | Test grabbed `#autoSaveBadge` in header, **AND** probe confirmed real `.toast` overlaps `.keypad-dock` by `4.2px` and header is `324px` tall! |
| 19 | `tier2:642` offline SW reload | **Real App Bug (R3)** | `caches.match` fails on `Vary: Origin` with `crossorigin` JS/CSS → blank white screen (`#app` empty) |
| 20 | `tier3:17` mod×script round-trip | **Helper mismatch** | Same `scriptRomanButton` mismatch as #4 |
| 21 | `tier3:149` section+line+save | **Helper mismatch** | Same `moveLineUpButton` mismatch as #3 |
| 22 | `tier3:203` `@media print` | **Real App Bug (R1)** | Timed out waiting for `.swara-note` after hitting Kan's `komal` button |
| 23 | `tier4:25` Scenario 1 Yaman | **Helper mismatch** | Same `scaleInput.fill()` on `<select>` as #1 |
| 24 | `tier4:165` Scenario 2 Bhairavi | **Real App Bug (R1)** | Timed out waiting for `.swara-note` after hitting Kan's `komal` button |
| 25 | `tier4:251` Scenario 3 Bhairav | **Helper mismatch** | Same `scriptRomanButton` mismatch as #4 |
| 26 | `tier4:359` Scenario 4 Alaap | **Real App Bug (R1)** | `mandraButton` hit Kan's `data-kan-mod="mandra"` |
| 27 | `tier4:403` Scenario 5 v1→v2 | **Helper mismatch** | Same `saveButton` mismatch as #7 |

*(21 passed tests include ALL 8 malformed/XSS rejection vectors, v1 HTML→AST upgrade, row-locked keyboard nav + Enter guard, Undo/Redo isolation + `Ctrl+Shift+Z`, metadata/section title undo, auto-save persistence, all 14 taals + Theka, Taal reflow + reload, Tanpura 12 keys incl. B + rapid OFF/ON race + GainNode disconnect, PWA manifest/SW registration, dense 4-note Chaugun clipping check!)*

### 1.6 `PROJECT.md` Bug Traceability Matrix Audit

| Category / ID | Status | Evidence / Notes |
|---|---|---|
| **High #1** XSS & unvalidated files | **PASS** | 8/8 E2E XSS/malformed rejections pass; `v1HtmlToAst.ts` inert `DOMParser` allowlist; zero executable sinks; 5MB cap in `serializer.ts` |
| **High #2** Multi-mod caret & stale `typingModifierSpan` | **PARTIAL (R2!)** | `selection.ts` clears `typingModifierSpan` on `selectionchange`/`focus`/`blur`/`render()`. Roman typing works in unit tests. **HOWEVER**, R2 shows clicking `#btnMod_komal` + `रे` + space + `#btnMod_komal` + `ग` creates nested `.swara-note` in live Chromium! |
| **High #3** `Ctrl+Shift+Z` & Undo hijacking cell | **PASS** | `shortcuts.ts:45-72` + E2E tests #10 & #32 pass |
| **High #4** Tanpura 320ms race, leak, missing `B` | **PASS** | `TanpuraController` per-session isolation, `stop()`/`disconnect()`, `B` `246.94 Hz` — E2E tests #13 & #36 pass |
| **Med #5** `insertKanNote`/`applyNotationWrap` guards | **PASS** | `requireActiveSwara()` + `getContainedRange()` checks both `startContainer`/`endContainer` |
| **Med #6** Duplicate wrap & flipped `tivra`/`taar` | **PASS** | Single canonical `alteration`/`octave` slots on `.swara-note`; CSS rules in `notation.css:264-428` order-invariant |
| **Med #7** Meta & section title undo history | **PASS** | `groupKey` coalescing + blur flush — E2E test #33 passes |
| **Med #8** Paste sanitization | **PASS** | `cellController.ts:519-540` plain-text only; probe `{"html":"ग","xss":false}` (re-run E2E #15 after R1 fix) |
| **Med #9** PDF/download edge cases | **PASS** | Off-screen `1050px` stage, exact `canvas.width / containerWidth`, empty `ranges` guard, `#ffffff` fill, `1000ms` deferred `revokeObjectURL`, `sanitizeFilename()` |
| **Med #10** Silent Taal-switch truncation | **PASS** | Confirmation modal (Cancel / Truncate undoable / Reflow) — E2E test #40 passes |
| **Low: Timers** (`showToast`, `saveAutoSave`) | **PASS** | Both clear prior timer IDs (`toast.ts:124-129`, `builtin-storage/index.ts:196-208`) |
| **Low: `<html lang="en">`, ARIA, labels, touch delete-line, shortcuts** | **PASS (minor)** | `lang="en"`, modal ARIA/Esc/backdrop, `<label for>`, icon `aria-label`, `role="textbox"`, `.line-actions` visible on touch/focus-within; minor: `Mod+S` vs `Ctrl/Cmd + S` wording in shortcuts modal |
| **Low: CDNs & PWA/SW** | **PARTIAL (R3!)** | Zero CDNs, local fonts/icons/manifest, SW registers — **HOWEVER**, R3 breaks offline reload completely! |
| **Low: `compositionend` sync** | **PASS** | Synchronous in `cellController.ts:444-516` (zero `setTimeout(...,0)`) |
| **Low: README `०`/stale ref & Rupak `×/0\|2\|3`** | **PASS** | `README.md` clean; Rupak `{ 0: '×/0', 3: '2', 5: '3' }` + NCERT note |
| **Low: Fragile tests** | **PASS** | Legacy string-sliced tests removed; Vitest unit/DOM tests clean |
| **A1** Flexbox space collapse | **PARTIAL (R2!)** | `.cell-swara` uses `display: block`, **but R2 causes `-12.9px` gap via nested span after space!** |
| **A2** Offline Tailwind crash | **PASS** | Zero Tailwind CDN; self-hosted CSS |
| **A3** `TAALS` prototype lookup | **PASS** | `Map`-backed `TaalRegistry`; `proto-taal` E2E test #22 passes |
| **A4** Pending mod leak from lyric | **PASS** | `selection.ts:103-105` clears pending on non-swara focus |
| **A5** `openProjectFile` empty/script/discard | **PASS** | Validator rejects empty sections; v1 defaults `script='deva'`; confirm modal before replacing content |
| **A6** `delLineBtn` clipped by `overflow-x` | **PASS** | `.line-actions` outside `.avartan-scroll` (`gridView.ts:485-489`) |
| **A7** `@media print` parity | **PASS** | `src/styles/print.css` hides chrome/dots/selection, white bg, `break-inside: avoid` |
| **A8** `document.fonts.ready` & clipped inputs in PDF | **PASS** | `builtin-pdf/index.ts:192-196` awaits fonts; `.meta-value-print` mirrors synced |
| **A9** `onpointerdown` selection preservation | **PASS** | All keypad buttons call `preventDefault()` + `rememberSwaraSelection()` |
| **A10** `composingSwara` stuck `true` | **PASS** | Reset on `compositionend`, `compositioncancel`, `focus`, `blur`, `render()` |
| **A11** Undo button vs `Ctrl+Z` + `Enter` | **PASS** | `commitDirtyCell()` before Undo; `Enter` blocked in `keydown` & `beforeinput` |
| **A12** Tanpura double-start, `resume()`, persistence, Ma/Ni | **PASS** | All implemented in `TanpuraController` |
| **A13** Quota/error badge honesty + debounce | **PARTIAL** | Debounced & truthful `'Save failed'`, minor: error detail string dropped before reaching tooltip |
| **A14** Accessible file input + mobile `accept` | **PASS** | `.sr-only` `<input type="file" accept=".swarlipi,application/json,.json">` |
| **A15** ARIA polish | **PASS** | Proper roles, labels, `aria-pressed`, `aria-expanded`, `role="toolbar"` |
| **A16** Mobile toast overlap | **FAIL (R4!)** | Toast overlaps `.keypad-dock` by `4.2px` at `390×844` AND header is `324px` tall |
| **A17** `insertKanNote` overwriting selected swara | **PASS** | `insertRange.collapse(position === 'pre')` preserves main swara |
| **A18** Punctuation wrapping, `\u00a0`, fixed `54px` height | **PASS** | `PUNCT_OR_SPACE_RE` guards, `\u00a0` normalized, `min-height: 4.35rem` (dense 4-note E2E test #43 passes!) |

---

## 2. Logic Chain

1. Static checks, strict TypeScript, ESLint, Prettier, all 59 Vitest tests, Vite production build, lazy chunk audit, zero-CDN audit, zero-XSS-sink audit, and `src/core` boundary audit all pass cleanly.
2. However, executing the **real browser** Playwright E2E suite (48 tests) and confirming every failure mode with targeted Chromium probes exposed **3 Critical production bugs** (R1: `[hidden]` overridden on `#kanPickerBar`; R2: nested `.swara-note` span & `-12.9px` space gap on `insertSwara` + space; R3: offline SW blank white screen due to `Vary: Origin` cache-match miss) and **1 Major mobile UX bug** (R4: `324px` header + `172px` dock + `4.2px` toast/dock overlap at `390×844`).
3. Separately, 10 selector/assertion mismatches in `tests/e2e/helpers.ts` and specs masked 15 tests (confirmed by direct probe that `#btnSave` does download, paste does sanitize, and `<select>` fields work intentionally).
4. Because R1, R2, R3 break core notation editing, modifier usability, and offline PWA functionality — and R4 degrades mobile usability — the work **cannot be approved** until those bugs (and the E2E helper selectors for a clean green 48/48 gate) are fixed.

---

## 3. Caveats

- Live visual inspection of generated `html2canvas-pro` `.pdf` binaries (Devanagari conjunct shaping) and real human listening to Web Audio Tanpura output are covered by the live Musician Expert QA track, not this verification script.
- `vite preview` in Vite 8 uses `vite:command-lock`; running against port `4173` while another preview process runs on `4179` required `--bypass-lock`.

---

## 4. Conclusion

**Verdict: `REQUEST_CHANGES`**

### Must-Fix Before Approval (App)
1. **R1 (Critical):** Add `[hidden] { display: none !important; }` in `src/styles/base.css` (and/or `.keypad-row[hidden] { display: none; }` in `src/styles/layout.css`) so `#kanPickerBar` is actually hidden when closed.
2. **R2 (Critical):** Fix `insertSwara` / `insertNodeAtSelection` / `placeCaretAfter` (`src/editor/cellController.ts`, `src/editor/selection.ts`) so typing a space after a modified swara and inserting another modified swara NEVER nests `.swara-note` inside `.swara-note` and preserves a positive horizontal space gap (`> 0px`). Add a regression test in `tests/dom/`.
3. **R3 (Critical):** Fix `public/sw.js` to pass `{ ignoreVary: true }` to `caches.match(...)` (and navigation fallback `cache.match(...)`) so `crossorigin` JS/CSS requests succeed offline even when responses carry `Vary: Origin`.
4. **R4 (Major):** Compact the mobile `390×844` `.studio-header` (currently `324px` tall!) and position `.toast-container` strictly above `.keypad-dock` (removing the `-12px` subtraction in `src/styles/layout.css:987`).

### Should-Fix (App Polish & E2E Green Gate)
5. Fix `TOKEN_TO_PITCH.get(token.toUpperCase())` → `.toLowerCase()` in `src/core/model/transliterate.ts:146`.
6. Render `av.meendSpans` overlays in Split 8+8 view (`src/editor/gridView.ts:464-483`) or clearly scope/adjust spans per half.
7. Forward `errorMessage` in `src/plugins/builtin-storage/index.ts:226-228` so quota errors show in `#autoSaveBadge` tooltip.
8. Update `tests/e2e/helpers.ts` (and regexes in `tier1-features.spec.ts:606`, `tier2-boundaries.spec.ts:366,484`) to match actual accessible names (`Save project file`, `Print notation`, `Roman full script`, `Delete ... section`, `Move line ... up`, `.toast-container`, `.kan-picker-bar`, `<select>` for `metaKeySa`/`metaForm`), and re-run the **full 48/48 E2E suite** after fixes!

*(Optional polish: unify `Mod+` vs `Ctrl/Cmd +` in `shortcuts.ts`, restrict `findAdjacentInSameRow` away from freeform lyric cells, guard `beats.length > expectedBeats` & forbidden keys in `validate.ts`, and optimize `store.dispatch` cloning on keystrokes.)*

---

## 5. Verification Method

After applying fixes, re-run in `/home/antigravity/Adityatandp/Swarlipi-Studio`:
```bash
npm run typecheck && npm run lint && npm test && npm run build && npm run format
node --check dist/sw.js
npm run test:e2e
```
**Pass criteria:** All commands exit `0`; `vitest` passes 100%; `playwright test` passes **48/48** (including offline reload, space gap `> 0px` with zero nested `.swara-note`, `#kanPickerBar` hidden by default, and mobile `390×844` zero header/dock toast overlap).

**Invalidation conditions:** Any test failure in Playwright, `#kanPickerBar` computing `display: flex` with `[hidden]`, any `.swara-note .swara-note` nesting, blank `#app` on offline reload, or toast overlapping header/dock on `390×844`.

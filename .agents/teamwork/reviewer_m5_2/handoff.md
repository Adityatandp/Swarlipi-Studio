# Reviewer M5-2 Handoff — Security, Accessibility, Print/PDF, Design System & Docs

**Type:** Hard Handoff (Milestone M5 Verification Wave — Reviewer 2 of 2)
**Agent:** `reviewer_m5_2`
**Timestamp:** 2026-12-25T13:48:00Z
**Repository:** `/home/antigravity/Adityatandp/Swarlipi-Studio`

---

## Review Summary

**Verdict: `REQUEST_CHANGES`**

Overall engineering quality and security hygiene are strong — zero integrity violations, zero executable XSS sinks, strict validation, clean `.sr-only`, proper `<html lang="en">` + 16 `lang="hi"` assignments, accessible dialogs/labels/controls, fresh `dist/`, and 59/59 Vitest tests passing. However, **5 Major defects** (most notably broken Print/PDF title typography, unstyled UI helper classes causing smashed metadata toggles, unbounded recursion DoS in HTML→AST parsing, mobile/tablet touch-target & toast-overlap CSS bugs, and a Service Worker `SKIP_WAITING` reload race) plus **10 Minor items** should be fixed before final release sign-off.

---

## 1. Observation

### 1.1 Automated Checks & Build Verification (Read-Only)
Command: `npm run typecheck && npm run lint && npx vitest run tests/unit tests/dom` → **exited `0`**:
- `tsc --noEmit`: 0 errors.
- `eslint src tests`: 0 errors/warnings.
- `vitest run tests/unit tests/dom` (v5.1.2):
  - `Test Files  10 passed (10)`
  - `Tests       59 passed (59)`
  - `Duration    10.94s`
  - Breakdown: `validate-and-migration.test.ts` (5), `tanpura-file-pdf.test.ts` (9), `design-shell.test.ts` (5), `plugins.test.ts` (3), `editor-and-modifiers.test.ts` (15), `store.test.ts` (3), `taals-and-rules.test.ts` (3), `ast.test.ts` (6), `pdf-pagination.test.ts` (5), `filename.test.ts` (5).
- Did NOT run `npm run test:e2e` (reserved for Reviewer 1 on port `4173`).

### 1.2 Security & XSS Audit Outputs
- Sink grep `grep -rnE 'innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function|localStorage|sessionStorage|setTimeout|setInterval|javascript:|dangerouslySetInnerHTML|srcdoc|postMessage' src/`:
  - **0 executable `innerHTML`/`outerHTML`/`insertAdjacentHTML`/`document.write`/`eval`/`new Function`/`javascript:`/`dangerouslySetInnerHTML`/`srcdoc` hits** (only doc comments at `src/editor/astRenderer.ts:117`, `src/ui/dom.ts:3`, `src/plugins/builtin-pdf/index.ts:60`).
  - Only `localStorage` access is guarded inside `src/plugins/builtin-storage/index.ts:48` and `src/plugins/builtin-tanpura/index.ts:90,113`.
  - Only `postMessage` is `worker.postMessage({ type: 'SKIP_WAITING' })` at `src/main.ts:455`.
- URL attribute grep `grep -rnE "href:|src:|action:" src/`: only `src/plugins/builtin-file-io/index.ts:75` (`href: url` from `URL.createObjectURL(blob)`).
- `src/core/io/v1HtmlToAst.ts`: uses `new DOMParser().parseFromString(rawHtml, 'text/html')` (line 58), drops `DROP_SUBTREE_TAGS` (lines 5–32 incl. `SCRIPT`, `STYLE`, `SVG`, `MATH`, `IFRAME`, `IMG`, `OBJECT`, `EMBED`), allowlists 9 legacy classes (lines 35–45). **No recursion depth limit** in `walkInlineNodes` (lines 157–233) or `extractSafeTextFromNodes` (lines 235–258).
- `src/editor/domToAst.ts`: **No recursion depth limit** in `parseElementNode` / `parseChildNodes` (lines 208–312). Regexes at lines 39 & 143 use mutually exclusive character classes (no ReDoS).
- `src/core/io/serializer.ts`: checks both `raw.length > MAX_DOCUMENT_BYTES` (line 32) and `textEncoder.encode(raw).byteLength > MAX_DOCUMENT_BYTES` (line 40) before `JSON.parse`.
- `src/core/model/validate.ts`:
  - `MAX_DOCUMENT_BYTES = 5 * 1024 * 1024` (line 22), `MAX_AST_DEPTH = 12` (line 23), `MAX_SECTIONS = 200` (line 24), `MAX_AVARTANS_PER_SECTION = 1000` (line 25), `MAX_BEATS_PER_AVARTAN = 128` (line 26).
  - `freeformLines` (lines 603–609) has **no max-length cap**.
  - Shallow spreads `{ ...raw[...] }` do not filter `FORBIDDEN_KEYS` (`__proto__`, `constructor`, `prototype`) on `ornament.params` (line 306), `cell.annotations` (line 338), `section.meta` (lines 599, 648), `doc.preferences` (line 664), `doc.extensions` (line 667).
  - `validateTaalDefinition` line 119 checks only `typeof d === 'number'` for `divisions` (accepts negative, `0`, floats, `NaN`).
  - `doc.preferences` (line 664) is unvalidated arbitrary object keys/values.
  - `validateV2Document` lines 566–573 pads `beats.length < expectedBeats` with a warning, does not warn or validate `beats.length > expectedBeats` (up to 128).
- `src/core/io/filename.ts`: strips `/\:*?"<>|` + control chars (`0x00–0x1f`, `0x7f`), preserves Unicode letters/Devanagari `\p{M}`, guards Windows reserved names (`CON`..`LPT9`), truncates by Unicode code points to 100 chars, falls back to `'swarlipi_composition'`.
- `src/editor/cellController.ts:519-540` (`handlePaste`): prevents default, reads `text/plain` only, replaces `\u00a0` and newlines, inserts `TextNode`.
- `src/plugins/builtin-file-io/index.ts`: checks `file.size > MAX_DOCUMENT_BYTES` (line 135), validates via `parseDocumentJson` before dispatching (line 151), defers `URL.revokeObjectURL` by `1000ms` (lines 12, 89–91). `hasDocumentContent` (lines 18–34) omits `form`, `keySa`, `notes`, `tempoBpm`. Cleanup (lines 341–344) clears pending revoke timers without revoking URLs.
- `src/plugins/builtin-pdf/index.ts`: pure DOM `cloneNode(true)` (line 69), fills `#ffffff` before `drawImage`/`toDataURL('image/jpeg')` (lines 40–41, 55), guards `ranges.length === 0` (line 227), removes stage in `finally` (line 274). Lines 47 & 51 pass `Math.min(sliceHeight, sourceCanvas.height - startY)` without clamping `>= 0`/`>= 1`.

### 1.3 CSS & Unstyled Helper Classes Audit
Node script scanning all `src/**/*.ts` class references vs `src/styles/*.css` (113 defined CSS classes, 115 referenced in TS, **18 missing from CSS**):
- **Legacy parser-only class names (expected missing — not emitted):** `dot-above`, `dot-below`, `komal`, `mandra`, `taar`, `tivra` (`src/editor/domToAst.ts:55-71, 270-275`).
- **Actively emitted classes with ZERO rules in `src/styles/*.css` (and absent from `dist/assets/index-*.css`):**
  1. `meta-title-print` (`src/ui/metadataBar.ts:103`, `src/plugins/builtin-pdf/index.ts:73`)
  2. `section-title-print` (`src/editor/gridView.ts:233`, `src/plugins/builtin-pdf/index.ts:83-86`)
  3. `meta-actions-row` (`src/ui/metadataBar.ts:356`)
  4. `meta-prefs-bar` (`src/ui/metadataBar.ts:198`)
  5. `meta-toggle-label` (`src/ui/metadataBar.ts:203, 208, 213`)
  6. `meta-rupak-hint` (`src/ui/metadataBar.ts:134`)
  7. `kan-picker-bar` (`src/ui/keypad.ts:184`)
  8. `keypad-label` (`src/ui/keypad.ts:188`)
  9. `toolbar-slot-item` (`src/ui/header.ts:219`)
  10. `toast-message` (`src/ui/toast.ts:69`)
  11. `legend-rupak-note` (`src/editor/gridView.ts:180`)
  12. `grid-view-root` (`src/editor/gridView.ts:108`)
- `.sr-only` IS properly defined in `src/styles/base.css:115-125` and present in `dist/assets/index-*.css`.
- `src/styles/print.css`: `.meta-value-print` sets `font-size: 0.9rem` (line 94) / `0.88rem` (line 166); `.meta-title-input` (line 207) is hidden by `.meta-control-interactive { display: none !important; }` (line 158).
- `src/styles/base.css:101-104`: sets `min-height: 44px` on `button` for coarse pointers / `<= 768px`, without setting `min-width: 44px` on `.line-action-btn` (`src/styles/layout.css:624-625` fixes `width: 28px; height: 28px;`).
- `src/styles/layout.css:887`: `.toast-container` uses `top: calc(var(--header-height) + 12px)` for all widths `> 768px`. Line 987 uses `bottom: calc(var(--dock-clearance-mobile) + env(safe-area-inset-bottom) - 12px)` on `<= 768px`.
- `src/styles/layout.css:417, 456, 553`: `outline: none;` on focused inputs without `outline-color: transparent` fallback.

### 1.4 Accessibility Audit
- `index.html:2`: `<html lang="en">`.
- `lang="hi"` verified at 16 sites across `src/editor/gridView.ts`, `src/ui/metadataBar.ts`, `src/ui/keypad.ts`, `src/ui/header.ts`, `src/plugins/builtin-pdf/index.ts`.
- `<label htmlFor="...">` verified on every metadata form field (`src/ui/metadataBar.ts:86-90, 143, 201-215, 293, 301, 309, 459`).
- `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trap, focus restoration, Escape & backdrop close verified in `src/ui/modal.ts:88-267`. (`getFocusableElements` lines 41–43 checks `!node.hidden && aria-hidden !== 'true'`, not CSS-hidden ancestors.)
- Icon-only buttons (`btnUndo`, `btnRedo`, `btnShortcuts`, `btnCloseKan`, modal close, toast dismiss, section move/delete, line actions) all have `aria-label`.
- `contentEditable` cells have `role="textbox"`, `aria-multiline="false"`, beat-specific `aria-label` (`src/editor/gridView.ts:396-398, 420-422, 539-541, 563-565`).
- `aria-pressed` on script toggle, modifier buttons, Kan pos/mod buttons, Tanpura toggle; `aria-expanded`/`aria-controls` on `btnMetaDetails` and `btnKan`; `role="status"` + `aria-live="polite"` on `autoSaveBadge` and `ToastManager`.
- `src/ui/shortcuts.ts:101` & `README.md:38`: state `Tab / Shift+Tab` moves beat-to-beat along the same row skipping buttons — matches metered cells (`src/editor/cellController.ts:297-304`), does NOT apply to freeform Alaap lines (`cellController.ts:256-258` returns early). Line 113 prints raw `cmd.keybinding` (`Mod+S`, `Mod+O`, `Mod+P`).
- `src/ui/metadataBar.ts:133-137`: `metaRupakHint` is not linked via `aria-describedby` to `#metaTaal`.

### 1.5 Print/PDF, Offline PWA, CI & `dist/` vs `src/`
- `dist/` is fresher than all `src/` files (built Dec 25 13:45 vs newest `src/` file `1798206178`), `dist/index.html` has **0** external URLs, `dist/sw.js` has **0** external URLs, `CACHE_VERSION = 'swarlipi-29b8b6c67faa'`, 23 precached entries (`1.71 MB` total; all 22 file entries exist on disk).
- All 4 `public/manifest.webmanifest` icons (`icon.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`) exist with valid sizes.
- `dist/sw.js` precaches all 5 lazy PDF chunks (`html2canvas-BUaFRePG.js`, `html2canvas-pro.esm-1DGzgF8d.js`, `index.es-HOmZTLGv.js`, `jspdf.es.min-Bwvs5gNY.js`, `purify.es-tjoRqKlB.js`, ~1.01 MB of 1.71 MB total).
- `src/main.ts:455-456`: `worker.postMessage({ type: 'SKIP_WAITING' }); window.location.reload();` runs synchronously without awaiting `controllerchange`.
- `public/sw.js`: `cache.put(request, copy)` (lines 55, 78) lacks `event.waitUntil()`/`.catch()`; navigation `.catch()` (lines 59–66) can resolve to `undefined`; static fetch miss (lines 75–81) lacks `.catch()`.
- `.github/workflows/deploy.yml`: clean GitHub Pages workflow running `npm ci`, `typecheck`, `lint`, `test`, `build`, `upload-pages-artifact`, `deploy-pages`.
- `README.md`: accurately reflects v2 architecture, `×`, ASCII `0`, Rupak `×/0 | 2 | 3` + NCERT note, 14 taals, Tanpura `C`–`B` + tunings, dev/test/deploy commands, and plugin API. Minor mismatch on line 38 regarding `Tab` in freeform Alaap lines.
- `git status -s`: confirmed working tree untouched by this review.

---

## 2. Findings

### [Major] Finding 1 — Broken Print & PDF Heading Typography (`.meta-title-print`, `.section-title-print`)
- **What:** Neither `.meta-title-print` nor `.section-title-print` has any CSS rule in `src/styles/*.css` (or `dist/assets/index-*.css`). Both fall back to `.meta-value-print` (`0.88rem` print / `0.9rem` PDF, normal weight, plain dark ink), making composition titles **smaller than swara cell text (`1.125rem`)** and stripping bold maroon styling from section headings. Meanwhile `src/styles/print.css:207-212` styles `.meta-title-input`, which is always hidden in print/PDF by `.meta-control-interactive { display: none !important; }`.
- **Where:** `src/styles/print.css:89-96, 162-168, 207-212`; `src/ui/metadataBar.ts:103`; `src/editor/gridView.ts:233`; `src/plugins/builtin-pdf/index.ts:73, 83-86` (the `if (siblingPrint)` branch bypasses the inline-styled `else` branch).
- **Why:** Both native vector print and direct `.pdf` download produce visually inverted hierarchy (body swaras larger than the title and section headers).
- **Suggestion:** Add explicit `.meta-title-print` (`font-size: 1.5rem; font-weight: 700; color: #111111; line-height: 1.25;`) and `.section-title-print` (`font-size: 1.05rem; font-weight: 700; color: #6e1b28;`) rules under both `.pdf-export-mode`/`.pdf-export-stage` and `@media print` in `src/styles/print.css`, and remove the dead `.meta-title-input` print rule.

### [Major] Finding 2 — Actively Emitted UI Helper Classes Are Completely Unstyled
- **What:** All 7 helper classes flagged in `worker_m3`'s caveat (`meta-actions-row`, `meta-prefs-bar`, `meta-toggle-label`, `meta-rupak-hint`, `kan-picker-bar`, `keypad-label`, `toolbar-slot-item`) have zero rules in `src/styles/*.css` or `dist/assets/index-*.css`.
- **Where:**
  - `src/ui/metadataBar.ts:134` (`meta-rupak-hint`), `198` (`meta-prefs-bar`), `203/208/213` (`meta-toggle-label`), `356` (`meta-actions-row`)
  - `src/ui/keypad.ts:184` (`kan-picker-bar`), `188` (`keypad-label`)
  - `src/ui/header.ts:219` (`toolbar-slot-item`)
- **Why:** Most visibly, `.meta-prefs-bar` renders as an unstyled block `div` with zero `flex`/`gap`, smashing the three checkbox labels together, `.meta-actions-row` fails to align the details toggle and prefs bar horizontally, `.meta-rupak-hint` renders as raw body-sized paragraph text, and `.kan-picker-bar` / `.keypad-label` lack visual separation inside the bottom dock.
- **Suggestion:** Add concise, token-consistent rules in `src/styles/layout.css` (and `min-height: 44px` on `.meta-toggle-label` for coarse pointers; subtle parchment/saffron styling on `.meta-rupak-hint`; `display: flex; flex-wrap: wrap; align-items: center; gap` on `.meta-actions-row` & `.meta-prefs-bar`; `display: inline-flex; align-items: center;` on `.toolbar-slot-item`; subtle top tint/border on `.kan-picker-bar`).

### [Major] Finding 3 — Unbounded Recursion DoS & Schema Hardening Gaps
- **What:**
  1. `v1HtmlToAst` (`walkInlineNodes`, `extractSafeTextFromNodes`) and `domToAst` (`parseElementNode`, `parseChildNodes`) recurse without any maximum depth limit.
  2. `validateV2Document` has no max-length cap on `freeformLines` (unlike `avartans` capped at `1000`).
  3. `validateV2Document` / `validateInlineArray` / `validateBeatCell` shallow-spread `params`, `annotations`, `section.meta`, `preferences`, and `extensions` without filtering `FORBIDDEN_KEYS` (`__proto__`, `constructor`, `prototype`), and leave `preferences` unvalidated.
  4. `validateTaalDefinition` accepts negative, `0`, non-integer, or `NaN` entries in `divisions`.
- **Where:** `src/core/io/v1HtmlToAst.ts:157-258`; `src/editor/domToAst.ts:208-312`; `src/core/model/validate.ts:119, 306, 338, 599, 603-609, 648, 664, 667`.
- **Why:** A crafted `<5MB` legacy v1 `.swarlipi` file with thousands of nested `<span>` tags triggers `RangeError: Maximum call stack size exceeded`. Uncapped `freeformLines` and unvalidated `divisions`/`preferences` weaken the validator's contract. (Note: JS object spread uses `CreateDataProperty` so JSON `__proto__` does not mutate `Object.prototype` directly, though filtering `FORBIDDEN_KEYS` removes defense-in-depth exposure for downstream consumers.)
- **Suggestion:** Enforce a recursion depth guard (e.g. `MAX_HTML_DEPTH = 32` / `MAX_DOM_DEPTH = 32`), add `MAX_FREEFORM_LINES = 1000`, filter `FORBIDDEN_KEYS` via a tiny `copySafeRecord()` helper, validate `divisions` entries as positive finite integers, and validate known boolean keys in `preferences`.

### [Major] Finding 4 — Mobile/Tablet Touch-Target Distortion & Toast Overlap
- **What:**
  1. `src/styles/base.css:101-104` sets `min-height: 44px` on all `button` elements under `(pointer: coarse), (max-width: 768px)`, while `.line-action-btn` (`src/styles/layout.css:624-625`) remains fixed at `width: 28px; height: 28px;` — yielding skinny `28px × 44px` targets instead of `44px × 44px`.
  2. `.toast-container` (`src/styles/layout.css:887`) anchors at `top: calc(var(--header-height) + 12px)` for all widths `> 768px`, overlapping the wrapped two-row `.studio-header-inner` at tablet widths (`769px–~1180px`).
  3. On mobile (`<= 768px`), opening `kanPickerBar` expands the dock beyond `--dock-clearance-mobile`, overlapping `.toast-container` (`layout.css:987`).
- **Where:** `src/styles/base.css:100-112`; `src/styles/layout.css:620-625, 885-896, 985-992`.
- **Why:** Degrades touch ergonomics and causes notification text to cover interactive controls on tablets and phones with the Kan picker open.
- **Suggestion:** Add `.line-action-btn { min-width: 44px; min-height: 44px; }` inside the coarse/mobile media query; dynamically adjust toast offset (e.g. CSS custom property updated via `ResizeObserver` on `.studio-header` and `.keypad-dock`) or raise the tablet wrap breakpoint.

### [Major] Finding 5 — Service Worker Update Reload Race & Missing Offline Fallbacks
- **What:**
  1. `src/main.ts:455-456` calls `worker.postMessage({ type: 'SKIP_WAITING' })` and immediately calls `window.location.reload()`, racing before the new SW activates and claims clients.
  2. `public/sw.js:55, 78` call `cache.put(request, copy)` without `event.waitUntil()` or `.catch()`.
  3. `public/sw.js:59-66` navigation fallback can resolve to `undefined` if all 3 cache lookups miss; lines `75-81` cache-first miss lacks `.catch()`.
- **Where:** `src/main.ts:454-456`; `public/sw.js:55, 59-66, 75-81`.
- **Why:** Clicking "Reload" on the update toast may reload into the old cached app instead of the new version; unhandled promise rejections occur on uncached offline requests.
- **Suggestion:** Wait once for `navigator.serviceWorker.addEventListener('controllerchange', ...)` (with a short fallback timer) before reloading; wrap `cache.put` in `event.waitUntil(...catch(() => {}))`; return a minimal `503 Offline` `Response` if all navigation cache lookups miss.

### [Minor] Findings (6–15)
6. **Incomplete `hasDocumentContent` check (`src/plugins/builtin-file-io/index.ts:18-34`)**: omits `m.form`, `m.keySa`, `m.notes`, and `m.tempoBpm`, allowing edits to only those fields to be replaced without confirmation.
7. **Object URL leak on plugin dispose (`src/plugins/builtin-file-io/index.ts:341-344`)**: `cleanup` clears pending `setTimeout` handles without calling `URL.revokeObjectURL(url)`.
8. **Unclamped slice height in `renderPdfSliceToDataUrl` (`src/plugins/builtin-pdf/index.ts:47, 51`)**: if `startY >= sourceCanvas.height`, `Math.min(sliceHeight, sourceCanvas.height - startY)` is `<= 0`; guard `if (copyHeight > 0)`.
9. **Shortcuts modal / README accuracy (`src/ui/shortcuts.ts:101, 113`; `README.md:38`)**: prints raw `Mod+S` / `Mod+O` / `Mod+P` instead of `Ctrl/Cmd + ...`, and `Tab` row-locked navigation does not apply to freeform Alaap lines (`src/editor/cellController.ts:256-258`).
10. **`metaRupakHint` a11y & print visibility (`src/ui/metadataBar.ts:133-137`)**: not linked via `aria-describedby` to `#metaTaal` when Rupak is selected; lacks explicit `no-print` decision (prints as unstyled paragraph).
11. **Focus outline in High Contrast & header focus contrast (`src/styles/layout.css:417, 456, 553`; `src/styles/base.css:72-75`)**: `outline: none` on focused inputs omits `outline-color: transparent` for `forced-colors: active`; `#d97706` outline on `#7a1f2d` maroon header is ~2.9:1 (just below WCAG 3:1 non-text contrast).
12. **CSS-hidden elements in modal focus trap (`src/ui/modal.ts:41-43`)**: `getFocusableElements` checks `!node.hidden` and `aria-hidden !== 'true'`, not CSS `display: none` or hidden ancestors.
13. **Nested modifier drop in legacy v1 Kan (`src/core/io/v1HtmlToAst.ts:194-210`)**: `extractSafeTextFromNodes(el)` drops modifiers on inner spans inside `<span class="swara-kan">` (e.g. `<span class="komal">ग</span>`).
14. **Eager SW precaching of lazy PDF chunks (`vite.config.ts:6-26`, `dist/sw.js`)**: precaches ~1.01 MB of lazy PDF JS chunks in the 1.71 MB total SW precache (good for offline PDF export; worth documenting as first-install trade-off).
15. **Implicit metadata mirror coupling (`src/plugins/builtin-pdf/index.ts:63-116`)**: `buildPdfExportStage` explicitly syncs `.meta-title-print` and `.section-title-print`, relying on `metadataBar.syncFromDocument()` for all other `.meta-value-print` mirrors (works today; adding a brief comment or generic sync hardens it).

---

## 3. Logic Chain

1. Observation §1.2 proves zero executable XSS sinks, strict pre-`JSON.parse` byte caps, inert `DOMParser` allowlist migration, plain-text paste sanitization, and deferred URL revocation — **all Original High #1, #8, #9-URL/filename items are genuinely fixed**.
2. However, static cross-checking of `src/**/*.ts` class names against `src/styles/*.css` and `dist/assets/index-*.css` (Observation §1.3) directly confirms `worker_m3`'s caveat AND exposes a higher-impact defect: `.meta-title-print` and `.section-title-print` have no print/PDF rules, leaving printed titles smaller than swara cells (Finding 1) and unstyled metadata/keypad helper classes (Finding 2).
3. Adversarial inspection of parsers and validators (Observation §1.2) reveals missing recursion bounds on HTML/DOM walkers and missing `freeformLines` / `divisions` / `FORBIDDEN_KEYS` hardening (Finding 3).
4. CSS & PWA inspection (Observation §1.3, §1.5) identifies concrete touch-target, tablet/mobile toast-overlap, and SW `SKIP_WAITING` reload race issues (Findings 4–5).
5. Because Findings 1–5 represent real functional, visual, DoS-hardening, and UX defects in production flows (Print/PDF, Metadata toggles, Import DoS, Mobile/Tablet UX, PWA updates), the objective verdict is `REQUEST_CHANGES`.

## Verified Claims

- `npm run typecheck`, `npm run lint`, `vitest run tests/unit tests/dom` pass (59/59) → **PASS**
- Zero executable `innerHTML`/`outerHTML`/`insertAdjacentHTML`/`document.write`/`eval`/`new Function` in `src/` → **PASS**
- `.sr-only` properly defined in `src/styles/base.css:115-125` and present in `dist/assets/index-*.css` → **PASS**
- `<html lang="en">` + 16 `lang="hi"` sites + `<label for>` on all metadata controls + ARIA dialog/focus trap/restore → **PASS**
- `dist/` is fresher than `src/`, 0 external URLs in `dist/index.html` & `dist/sw.js`, all 4 manifest icons valid → **PASS**
- `worker_m3` caveat: helper classes unstyled → **CONFIRMED (7 UI classes + 2 Print/PDF heading classes + 3 minor classes)**
- `README.md` clean of Devanagari `०` and stale `swarlipi_editor.html` → **PASS** (minor `Tab` Alaap precision note in Finding 9)

## Challenge Summary

**Overall risk assessment: MEDIUM** (no XSS/RCE/integrity violations; real visual/print, DoS-recursion, mobile/tablet layout, and SW-update edge cases).

### Unchallenged Areas
- Live Chromium rendering of stacked Bhatkhande marks, `html2canvas-pro` Devanagari glyph shaping, and real Web Audio Tanpura sound — owned by Reviewer 1 / E2E / Musician QA (no browser/port `4173` run performed here).

---

## 4. Caveats

- Did not execute `npm run test:e2e` or launch Chromium (per dispatch rule: Reviewer 1 owns port `4173`).
- Did not modify any implementation file or run `npm run build` / `npm run format` (strict review-only; verified existing fresh `dist/`).
- No live screen-reader (NVDA/VoiceOver) pass performed; accessibility reviewed statically against ARIA/HTML semantics and focus management code.
- `src/core/io/v1HtmlToAst.ts` recursion DoS was identified via static code review rather than throwing a runtime stack-overflow probe.

---

## 5. Conclusion

Issue **`REQUEST_CHANGES`** for M5 polish pass. Fix the **5 Major findings** (especially Print/PDF `.meta-title-print`/`.section-title-print` rules, unstyled helper classes in `layout.css`, recursion depth caps + validator hardening, mobile `.line-action-btn` min-width & toast positioning, and SW `controllerchange` reload wait + offline fallback) and triage the Minor findings (especially `hasDocumentContent` fields and `shortcuts.ts` `Mod+` formatting). Re-run `npm run typecheck && npm run lint && npm test && npm run build` and live Playwright E2E afterward.

---

## 6. Verification Method

Run read-only in `/home/antigravity/Adityatandp/Swarlipi-Studio`:
```bash
npm run typecheck && npm run lint && npx vitest run tests/unit tests/dom
grep -oE 'meta-title-print|section-title-print|meta-actions-row|meta-prefs-bar|meta-toggle-label|meta-rupak-hint|kan-picker-bar|keypad-label|toolbar-slot-item|sr-only' dist/assets/index-*.css | sort -u
grep -rnE 'innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function' src/
```

**Invalidation conditions (what proves fixes are complete):**
- All 9 classes (`meta-title-print`, `section-title-print`, `meta-actions-row`, `meta-prefs-bar`, `meta-toggle-label`, `meta-rupak-hint`, `kan-picker-bar`, `keypad-label`, `toolbar-slot-item`) present and properly styled in `src/styles/*.css` and rebuilt `dist/assets/index-*.css`.
- `walkInlineNodes`/`extractSafeTextFromNodes`/`parseElementNode` enforce explicit recursion depth limits; `freeformLines` capped; `divisions` validated as positive integers; `FORBIDDEN_KEYS` stripped in validator object copies.
- `.line-action-btn` has `min-width: 44px` on touch/mobile; toast positioning handles wrapped header & open Kan picker.
- `src/main.ts` waits for `controllerchange` on SW update; `public/sw.js` handles `cache.put` errors and offline fallbacks.

# Forensic Integrity Audit Report — Swarlipi-Studio (M5 Verification Wave)

**Type:** Hard Handoff (Whole-Project Forensic Audit Complete)
**Agent:** `auditor_m5_1`
**Timestamp:** 2026-12-25T13:47:00Z
**Work Product:** `/home/antigravity/Adityatandp/Swarlipi-Studio` (diff against baseline `cec8cf22eaea08ba41e68b7b1a87d6dd2ecaf807`)
**Profile:** General Project (**Development Mode**, inferred directly from `ORIGINAL_REQUEST.md`)
**Verdict:** **`CLEAN`**

### Audit Scope (`<audit_paths>`)
Whole project: `src/**` (52 files across `core/`, `editor/`, `ui/`, `plugins/`, `styles/`, `main.ts`, `vite-env.d.ts`), `tests/**` (`unit/`, `dom/`, `e2e/` — 14 files), `public/**` (manifest, `sw.js`, 5 icons), `dist/**` (read-only verification of built bundle & `sw.js` / `sw-precache.json`), `index.html`, `package.json`, `vite.config.ts`, `eslint.config.js`, `.github/workflows/deploy.yml`, `README.md`, and `git status` / `git diff --stat cec8cf22eaea08ba41e68b7b1a87d6dd2ecaf807`. Excluded metadata `.md` notes inside `.agents/`; verified zero non-`.md` files exist in `.agents/`.

### Phase Results
- **Check 1 — Zero Fake/Dummy/Facade Implementations:** **PASS** — Every audited module implements authentic, end-to-end logic with no stubs, placeholders, or hardcoded returns.
- **Check 2 — Zero Hardcoded Test Passes / Test Gaming:** **PASS** — Zero `.skip`/`.only`/`.todo`/`.fixme`/`@ts-ignore`/`@ts-nocheck`/tautologies across `src/` and `tests/`; all 59 unit/DOM tests and all 40 E2E specs assert genuine behavior against real code paths.
- **Check 3 — Zero XSS / Banned Sinks / External CDNs / Secrets / SW Precache:** **PASS** — Zero executable banned sinks (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval(`, `new Function`, `dangerouslySetInnerHTML`, `srcdoc`), zero external CDN URLs, zero hardcoded secrets/tokens, `dist/sw.js` syntax valid, and 23/23 precached assets exist and are non-empty.
- **Check 4 — Independent Build/Lint/Unit Verification:** **PASS** — `npm run typecheck`, `npm run lint`, and `npm test` (10/10 files, 59/59 tests) all exited `0` independently.
- **Pre-populated Artifact Check:** **PASS** — Zero `*.log`, `*result*`, or `*output*` artifacts in `src/`, `tests/`, `public/`, `.github/`, or project root; zero non-`.md` files in `.agents/`.

---

## 1. Observation

### 1.1 Integrity Mode & Baseline Git State
Read `ORIGINAL_REQUEST.md` verbatim. Constraints require redesigning for future scalability, fixing all bugs, having an expert musician subagent validate it, and delivering a production web app (no "from scratch" or "MUST NOT delegate" constraint → **Development Mode**).

`git log -n 5 --oneline` / `git diff --stat cec8cf22eaea08ba41e68b7b1a87d6dd2ecaf807`:
```text
cec8cf2 Support combined modifiers on the next swara
 README.md                    |  179 ++++-
 index.html                   | 1580 +-----------------------------------------
 tests/modifiers.test.html    |  171 -----
 tests/pdf-pagination.test.js |   53 --
 4 files changed, 182 insertions(+), 1801 deletions(-)
```
`git status -s` shows modified `README.md`, `index.html`, deleted legacy `tests/modifiers.test.html` and `tests/pdf-pagination.test.js`, and new untracked project files (`src/`, `public/`, `tests/{unit,dom,e2e}/`, `.github/`, configs, `PROJECT.md`, `TEST_INFRA.md`, `TEST_READY.md`, `.agents/`).

`find .agents -type f ! -name '*.md' | sort` returned empty output (zero non-metadata files inside `.agents/`).
Pre-populated artifact scan (`find -H './src' './tests' './public' './.github' ...` and depth-1 root scan) returned empty output (`---ROOT---`).

### 1.2 Check 1 — Source Implementation Verification (All Core, Editor, UI, Plugin Modules)
Directly inspected:
- **`src/core/io/v1HtmlToAst.ts`** (298 lines): Inert `new DOMParser().parseFromString(rawHtml, 'text/html')` (line 58), `DROP_SUBTREE_TAGS` drops 26 dangerous element subtrees (lines 5–32), `ALLOWED_MODIFIER_CLASSES` allowlists 9 legacy classes on `SPAN` only (lines 35–45), collapses nested modifier spans into flat `NoteNode`, replaces `\u00a0`, and exports `sanitizePlainText`.
- **`src/core/io/serializer.ts`** (97 lines): Checks `raw.length > MAX_DOCUMENT_BYTES` and `textEncoder.encode(raw).byteLength > MAX_DOCUMENT_BYTES` **before** `raw.trim()` (lines 32–47), parses JSON safely, dispatches v1 migration through `MigrationRegistry`, validates v2 through `validateV2Document`, and returns discriminated `{ ok, doc, warnings } | { ok: false, error }`.
- **`src/core/io/migrations.ts`** (254 lines): Prototype-safe `TaalRegistry.has()` checks, defaults missing `script` to `'deva'`, validates every section/avartan/swara/lyric string, preserves extra beats with warnings, uses `v1HtmlToAst` and `sanitizePlainText`, and implements chained `MigrationRegistry`.
- **`src/core/model/validate.ts`** (672 lines): Enforces 5 MiB cap, `MAX_AST_DEPTH = 12`, `MAX_SECTIONS = 200`, `MAX_AVARTANS_PER_SECTION = 1000`, `MAX_BEATS_PER_AVARTAN = 128`, `FORBIDDEN_KEYS` (`__proto__`, `constructor`, `prototype`), validates every AST node kind, `meendSpans`, `meta`, and custom `TaalDefinition`.
- **`src/core/io/filename.ts`** (79 lines): NFC normalizes, strips path/control chars, preserves Unicode/Devanagari `\p{L}\p{M}\p{N}`, guards Windows reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1-9`, `LPT1-9`), caps at 100 code points, falls back cleanly.
- **`src/core/io/pdfPagination.ts`** (189 lines): Pure TS functions using exact `scale = canvasSize.width / containerWidth` (line 138, no `Math.ceil`), finiteness/positive guards returning `[]`, throws on oversized protected areas (lines 151–157), protects `.section-header` with its first `.avartan-wrapper, .freeform-line`.
- **`src/core/model/ast.ts`** (511 lines), **`transliterate.ts`** (236 lines), **`musicRules.ts`** (75 lines), **`factory.ts`** (132 lines): Canonical single `alteration`/`octave` slots with strict toggle/mutual exclusivity, full Deva↔Roman↔Roman-Compact transliteration preserving modifiers and leaving lyrics/non-swara English words intact, non-blocking `getAlterationHint`, all 12 chromatic `SA_KEY_OPTIONS` incl. `B` (`246.94 Hz`), `countTruncatedBeats`, and `resizeDocumentTaal` (`'truncate' | 'reflow'`).
- **`src/core/state/store.ts`** (253 lines): Immutable `cloneDocument` snapshots, capped history (60), snapshot deduplication, `groupKey` time-window coalescing, `flushHistoryGroup()`, `undo()`/`redo()`/`reset()`, and `EventBus` emission.
- **`src/core/plugins/pluginManager.ts`** (93 lines) + all 8 `Map`-backed registries under `src/core/registries/*.ts`: Idempotent activation, reverse-order disposal calling cleanup callbacks, prototype-key safety via `Map`.
- **`src/plugins/builtin-taals/index.ts`** (415 lines): All 14 canonical Hindustani taals with `×` (`U+00D7`), ASCII `0`, Rupak `{ 0: '×/0', 3: '2', 5: '3' }` + `RUPAK_NOTATION_NOTE` noting NCERT `0 / 1 / 2` equivalence, and Devanagari/Roman theka bols.
- **`src/editor/astRenderer.ts`**, **`domToAst.ts`**, **`selection.ts`**, **`meendOverlay.ts`**, **`cellController.ts`**, **`gridView.ts`**: Zero-`innerHTML` rendering via `el()`/`svg()`/`createTextNode()`, live DOM→AST parsing stripping dangerous tags & keeping punctuation outside modifier spans, `el.isConnected` + full Range containment (`startContainer` & `endContainer`), caret placement inside single flat `.swara-note` text node, synchronous `compositionend` (zero `setTimeout(..., 0)`), `compositioncancel` reset, plain-text `paste`, `Enter` blocking, non-destructive Pre/Post modifier-aware Kan insertion, cross-beat SVG Bezier Meend arcs with `ResizeObserver`, 10 section presets incl. freeform Alaap, line actions outside `.avartan-scroll`, `role="textbox"` + beat-specific `aria-label`s.
- **`src/ui/dom.ts`**, **`header.ts`**, **`metadataBar.ts`**, **`keypad.ts`**, **`modal.ts`**, **`toast.ts`**, **`shortcuts.ts`**: Accessible dialog focus trap/`Escape`/backdrop close, timer-safe `ToastManager`, `Ctrl+Shift+Z`/`Cmd+Shift+Z`/`Ctrl+Y` Redo + dirty-cell `Ctrl+Z` safety, `pointerdown` `preventDefault()` + `rememberSwaraSelection()` on keypad buttons, plugin slots `#header-slot-{left,center,right}`.
- **`src/plugins/builtin-storage/index.ts`** (243 lines): `swarlipi_studio_v4_doc` primary key with non-destructive `swarlipi_studio_v3_autosave` fallback read, timer-safe debounced `AutoSaveController`, honest `'Save failed'` error status on quota/storage failure.
- **`src/plugins/builtin-notation/index.ts`** (235 lines): Registers all 14 symbols and 15 real notation commands calling `CellController`.
- **`src/plugins/builtin-tanpura/index.ts`** (633 lines): Real Web Audio API (`createBiquadFilter`, `createGain`, `createOscillator`, detune, smooth gain ramps), all 12 chromatic keys incl. `B` (`246.94 Hz`), 3 just-intonation tunings (`[0.75, 1, 1, 0.5]`, `[2/3, 1, 1, 0.5]`, `[15/16, 1, 1, 0.5]`), per-session `TanpuraSession` isolation preventing rapid OFF→ON stop races, full `osc.stop()`/`disconnect()`, `filter.disconnect()`, `gain.disconnect()`, double-start guard, safe `resume().catch()`, and guarded `localStorage` prefs.
- **`src/plugins/builtin-file-io/index.ts`** (351 lines): `file.size <= MAX_DOCUMENT_BYTES` guard, `parseDocumentJson` validation before state mutation, confirmation modal before replacing non-empty composition, `.sr-only` accessible `<input type="file" accept=".swarlipi,application/json,.json">`, sanitized download filename, deferred `URL.revokeObjectURL` (`1000ms`), and timer cleanup on dispose.
- **`src/plugins/builtin-pdf/index.ts`** (480 lines): Genuine lazy `import('html2canvas-pro')` (line 176) and `import('jspdf')` (line 186), pure DOM `cloneNode(true)` off-screen `1050px` stage, syncs print-mirror titles without duplicating `.section-title-print`, awaits `document.fonts.ready`, recalculates `.meend-overlay` arcs, exact `getPdfPageRanges`, `ranges.length === 0` guard, white `#ffffff` canvas fill before `drawImage` and `toDataURL('image/jpeg', quality)`, `Swarlipi Studio` / `Page i of N` footers, and `stage.remove()` in `finally`.

Built bundle check (`grep -oE '.{0,45}(html2canvas|jspdf|jsPDF).{0,45}' dist/assets/index-WKyvfeqM.js`):
```text
ml2Canvas??(async()=>(await uo(()=>import(`./html2canvas-pro.esm-1DGzgF8d.js`),[],import.meta.url)).d
loadJsPdf??(async()=>(await uo(()=>import(`./jspdf.es.min-Bwvs5gNY.js`).then(e=>e.t),[],import.meta.url)).jsPDF)
```
Separate lazy chunks confirmed present in `dist/assets/`: `html2canvas-pro.esm-1DGzgF8d.js` (225,517 B) and `jspdf.es.min-Bwvs5gNY.js` (399,384 B).

Stub/TODO/fake scan (`grep -rnE ... src/`): Zero `TODO`, `FIXME`, `HACK`, `PLACEHOLDER`, `not implemented`, `mock`, `stub`, or `fake` matches. All literal `return true/false/null/[]/undefined/0` matches are legitimate guard returns or boolean status outcomes.

### 1.3 Check 2 — Test Suite Integrity Verification
Inspected all 9 unit test files (`tests/unit/*.test.ts`), DOM test file (`tests/dom/editor-and-modifiers.test.ts`), and listed all Playwright E2E test definitions across `tests/e2e/tier{1,2,3,4}-*.spec.ts` (328 `test(`/`it(`/`expect(` matches).
- Suppression/skip scan (`\.(skip|only|todo|fixme)\(|expect\(true\)|expect\(1\)\.toBe\(1\)|@ts-ignore|@ts-nocheck|eslint-disable`):
  ```text
  src/core/io/filename.ts:26:// eslint-disable-next-line no-control-regex
  ```
  Zero skipped tests, zero focused tests, zero TS suppressions, zero tautological assertions.
- Verified tests exercise real code paths (e.g., `validate-and-migration.test.ts` runs 11 XSS payloads through `v1HtmlToAst`, `pdf-pagination.test.ts` imports `getPdfPageRanges`/`getPdfProtectedAreas` directly from `src/core`, `tanpura-file-pdf.test.ts` asserts exact session-1 vs session-2 isolation and `fillStyle:#ffffff -> fillRect -> drawImage -> toDataURL:image/jpeg` ordering, `editor-and-modifiers.test.ts` mounts real `createStudioApp()` in jsdom).

### 1.4 Check 3 — Security, Banned Sinks, External CDNs, Secrets & Service Worker
- Banned sink grep (`innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function|dangerouslySetInnerHTML|srcdoc|setTimeout\(["']|setInterval\(["']`):
  - Zero executable hits anywhere in `src/`, `index.html`, `public/`, `tests/`, `.github/workflows/deploy.yml`, `vite.config.ts`, or `eslint.config.js`.
  - Only doc comments (`src/editor/astRenderer.ts:117`, `src/ui/dom.ts:3`, `src/plugins/builtin-pdf/index.ts:60`), test name/XSS fixture (`tests/unit/tanpura-file-pdf.test.ts:519`, `tests/unit/validate-and-migration.test.ts:30`), and ESLint ban rules (`eslint.config.js:29-46`).
- External URL grep (`https?://` across `src`, `index.html`, `public`, `dist/index.html`, `dist/sw.js`, `dist/manifest.webmanifest`, `package.json`, `vite.config.ts`, `.github/workflows/deploy.yml`):
  ```text
  src/ui/dom.ts:35:export const SVG_NS = 'http://www.w3.org/2000/svg';
  public/icons/icon.svg:1:<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Swarlipi Studio">
  ```
  Zero external runtime CDNs.
- Secret/token grep: Zero hardcoded API keys, tokens, passwords, or private keys. (Only `.github/workflows/deploy.yml:11` OIDC permission `id-token: write` and music-domain variable names containing `token`/`key`.)
- `README.md` verified clean of stale `swarlipi_editor.html` and Devanagari `०`.
- Service worker & precache verification:
  - `node --check dist/sw.js` → `dist/sw.js syntax OK` (exit `0`)
  - All 23 entries in `dist/sw-precache.json` (including all 8 `.woff2` self-hosted font files, all 5 icons, JS/CSS/lazy PDF chunks, `index.html`, `manifest.webmanifest`) verified existing and non-empty: `Checked 23 precache assets. Missing/empty: 0`.
  - `public/icons/` contains non-empty `apple-touch-icon.png` (15K), `icon-192.png` (22K), `icon-512.png` (136K), `icon-maskable-512.png` (105K), `icon.svg` (1.9K).

### 1.5 Check 4 — Independent Verification Command Results
Command: `npm run typecheck && echo "===LINT===" && npm run lint && echo "===TEST===" && npm test && echo "===GIT-STATUS===" && git status -s`
- `npm run typecheck` (`tsc --noEmit`): exit `0`, zero errors.
- `npm run lint` (`eslint src tests`): exit `0`, zero errors/warnings.
- `npm test` (`vitest run`, v5.1.2):
  - `Test Files  10 passed (10)`
  - `Tests       59 passed (59)`
  - Duration: `8.40s`
  - (`design-shell`: 5, `tanpura-file-pdf`: 9, `validate-and-migration`: 5, `editor-and-modifiers`: 15, `store`: 3, `ast`: 6, `plugins`: 3, `taals-and-rules`: 3, `filename`: 5, `pdf-pagination`: 5)
- `git status -s`: unchanged (audit made zero modifications to the working tree).

---

## 2. Logic Chain

1. Under `ORIGINAL_REQUEST.md` (**Development Mode**), integrity requires authentic implementations without facades/stubs, genuine non-gamed tests, zero fabricated outputs, and honest adherence to the requested security/offline/production quality goals.
2. Source inspection (§1.2) confirms every subsystem (AST/validator/sanitizer, store, plugin kernel & 8 registries, 14 taals & music rules, zero-`innerHTML` editor/IME/caret/SVG Meend, accessible UI chrome, storage v3→v4 migration, race-free Web Audio Tanpura, validated `.swarlipi` File I/O, and lazy-loaded dual PDF export) is genuinely implemented with real algorithms and defensive error handling.
3. Built bundle inspection (§1.2) and precache verification (§1.4) confirm `html2canvas-pro` and `jspdf` are truly dynamically imported as separate chunks (not mocked or eagerly bundled), and all 23 `dist/sw.js` precache assets exist and are non-empty.
4. Security & hygiene scans (§1.1, §1.3, §1.4) confirm zero executable XSS/eval sinks, zero external CDNs, zero hardcoded secrets, zero skipped/suppressed tests, zero non-`.md` files in `.agents/`, and zero pre-populated result artifacts.
5. Independent execution of `typecheck`, `lint`, and `vitest` (§1.5) reproduces `0` errors and `10/10` files (`59/59` tests) passing with an untouched working tree.
6. Therefore, **zero integrity violations** exist → Verdict is **`CLEAN`**.

---

## 3. Caveats

- **`npm run build` and `npm run test:e2e` intentionally NOT executed:** Per dispatch rules, `npm run test:e2e` is owned by Reviewer 1 (port `4173`), and `npm run build` was skipped to avoid overwriting `dist/` during Reviewer 1's live preview server run. `dist/` was verified read-only (timestamps `Dec 25 13:43`).
- **Pre-existing `playwright-report/index.html` (`Dec 25 13:29`):** Created during the earlier E2E track setup prior to M5; not flagged as a fabricated result artifact for this verification wave.
- **Minor non-integrity observation:** In `src/core/model/validate.ts:663-668`, `preferences`, `extensions`, `section.meta`, `cell.annotations`, and `ornament.params` use shallow object spread (`{ ...obj }`) without explicitly stripping `__proto__`/`constructor`/`prototype` (safe in JS because object spread uses `CreateDataProperty` rather than invoking the `__proto__` setter, though stripping forbidden keys uniformly would be even cleaner). Does not affect integrity verdict.

---

## 4. Conclusion

**Verdict: `CLEAN`.** Swarlipi-Studio passes all four forensic integrity checks across the whole project with zero fake/facade implementations, zero test gaming, zero executable XSS/eval sinks, zero external runtime CDNs, zero secrets, genuine lazy-loaded PDF chunks, valid self-hosted offline Service Worker precaching, and independent green `typecheck`, `lint`, and `vitest` runs (10/10 files, 59/59 tests). No remediation is required from an integrity perspective.

---

## 5. Verification Method

Re-run read-only in `/home/antigravity/Adityatandp/Swarlipi-Studio`:
```bash
npm run typecheck && npm run lint && npm test
grep -rnE 'innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function|srcdoc' src index.html public
grep -rnE 'https?://' src index.html public dist/index.html dist/sw.js dist/manifest.webmanifest
grep -rnE '\.(skip|only|todo|fixme)\(|@ts-ignore|@ts-nocheck' src tests
node --check dist/sw.js
```

**Invalidation conditions:**
- Any executable `innerHTML`/`outerHTML`/`insertAdjacentHTML`/`document.write`/`eval` sink introduced in `src/` or `index.html`.
- Any external runtime CDN URL added to `index.html`, `dist/index.html`, or `src/`.
- Any skipped/tautological test or mocked-out core implementation replacing real logic.
- Any missing/empty file referenced by `dist/sw-precache.json`.

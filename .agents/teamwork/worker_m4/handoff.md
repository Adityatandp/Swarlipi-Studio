# Worker M4 Handoff — Built-in Audio/Tanpura, File I/O, Dual PDF Export & Docs

**Type:** Hard Handoff (Milestone M4 Complete)
**Agent:** `worker_m4`
**Timestamp:** 2026-12-25T13:44:20Z
**Repository:** `/home/antigravity/Adityatandp/Swarlipi-Studio`

---

## 1. Observation

### 1.1 Files Created, Modified & Removed (Strict Exclusive Ownership)
- **Created:**
  - `src/plugins/builtin-tanpura/index.ts` — race-free Web Audio API Tanpura drone plugin (`TanpuraController`, `createBuiltinTanpuraPlugin`, `builtinTanpuraPlugin`, `TANPURA_TUNINGS`, `TANPURA_PREFS_KEY`, `computeStringFrequencies`, `loadTanpuraPrefs`, `saveTanpuraPrefs`).
  - `src/plugins/builtin-file-io/index.ts` — validated `.swarlipi` file I/O plugin (`hasDocumentContent`, `downloadBlobFile`, `createBuiltinFileIoPlugin`, `builtinFileIoPlugin`, `OBJECT_URL_REVOKE_DELAY_MS`).
  - `src/plugins/builtin-pdf/index.ts` — dual PDF export plugin (`renderPdfSliceToDataUrl`, `buildPdfExportStage`, `exportSheetToPdf`, `createBuiltinPdfPlugin`, `builtinPdfPlugin`).
  - `tests/unit/tanpura-file-pdf.test.ts` — 9 Vitest unit/DOM tests covering Tanpura race/B-key/tunings/filter+gain disconnect/persistence/blocked-resume/ARIA, File I/O deferred revoke/size-cap/malformed/XSS/sr-only/unsaved-confirm, and PDF white-bg-before-drawImage/stage-clone/empty-ranges/plugin-registration.
- **Modified:**
  - `src/main.ts` — imported and registered `createBuiltinTanpuraPlugin`, `createBuiltinFileIoPlugin`, and `createBuiltinPdfPlugin` inside `createStudioApp()` prior to `header.mountPluginSlots()`, wiring `options?.storage`, `cellController.commitDirtyCell()`, `modalManager.confirm()`, and `sheetPaper`.
  - `README.md` — documented v2 architecture, Bhatkhande conventions (`×`, ASCII `0`, Rupak `×/0 | 2 | 3` + NCERT `0 / 1 / 2` note), 14 taals, keyboard shortcuts, Tanpura guide, Print/PDF guide, dev/test/e2e/build/deploy commands, and `SwarlipiPlugin` extension guide. Removed Devanagari `०` and stale `swarlipi_editor.html` references.
- **Removed:**
  - `tests/pdf-pagination.test.js` (replaced by `tests/unit/pdf-pagination.test.ts`)
  - `tests/modifiers.test.html` (replaced by `tests/dom/editor-and-modifiers.test.ts` and `tests/e2e/*`)

No files in `src/core/**`, `src/editor/**`, `src/ui/**`, `src/styles/**`, `public/*`, or `tests/e2e/**` were modified.

### 1.2 Issues Caught & Fixed During M4
1. **PDF clone duplicate section title:** Checked `src/editor/gridView.ts` and saw `.section-title-print` already exists as a sibling of `.section-title-input` and `.meta-title-print` has no ID. Updated `buildPdfExportStage` in `src/plugins/builtin-pdf/index.ts` to sync existing `.meta-title-print` / `.section-title-print` mirrors and remove `.section-title-input` rather than inserting a duplicate element, plus strip `.selected` and disable `contenteditable`/`spellcheck` on cloned cells.
2. **TS property mismatch on `SectionNode`:** `hasDocumentContent` referenced `section.lines` instead of `section.freeformLines`. Fixed against `src/core/model/types.ts` (`section.freeformLines ?? []`).
3. **ESLint `@typescript-eslint/no-unused-expressions`:** Replaced short-circuit `&&` expression in `tests/unit/tanpura-file-pdf.test.ts:465` with an explicit `if` statement.

### 1.3 Final Verification Outputs (After Final Edit)
- `npm run typecheck && npm run lint && npm test && npm run build && npm run format`:
  - `tsc --noEmit`: exited `0`, zero errors.
  - `eslint src tests`: exited `0`, zero errors/warnings.
  - `vitest run` (v5.1.2): **10 passed (10)** test files, **59 passed (59)** tests (`tests/unit/tanpura-file-pdf.test.ts`: 9 tests, 238ms).
  - `vite build`: built in `786ms`:
    - `dist/index.html` — `1.22 kB` (gzip `0.55 kB`)
    - `dist/assets/index-CxI__ldy.css` — `35.97 kB` (gzip `7.20 kB`)
    - `dist/assets/index-WKyvfeqM.js` — `148.56 kB` (gzip `42.29 kB`)
    - `dist/assets/html2canvas-pro.esm-1DGzgF8d.js` — `225.51 kB` (gzip `71.13 kB`) [separate lazy chunk]
    - `dist/assets/jspdf.es.min-Bwvs5gNY.js` — `399.38 kB` (gzip `129.54 kB`) [separate lazy chunk]
    - jsPDF transitive lazy chunks: `html2canvas-BUaFRePG.js` (`198.52 kB`), `purify.es-tjoRqKlB.js` (`32.05 kB`), `index.es-HOmZTLGv.js` (`160.33 kB`)
    - Self-hosted Inter & Noto Sans Devanagari `.woff`/`.woff2` files bundled locally.
  - `prettier --check "src/**/*.{ts,css}" "tests/**/*.ts"`: `All matched files use Prettier code style!`
- Lazy chunk check (`grep -oE '.{0,40}(html2canvas|jspdf|jsPDF).{0,40}' dist/assets/index-*.js`):
  - Initial index chunk contains ONLY dynamic `import("./html2canvas-pro.esm-1DGzgF8d.js")`, dynamic `import("./jspdf.es.min-Bwvs5gNY.js")`, and plugin description strings — zero bundled `html2canvas` or `jspdf` implementation code.
- `node --check dist/sw.js`: `OK: dist/sw.js valid`
- XSS sink grep (`grep -rnE 'innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(' src`): **zero executable sinks** (only 3 doc comment mentions: `src/editor/astRenderer.ts:117`, `src/ui/dom.ts:3`, `src/plugins/builtin-pdf/index.ts:60`).
- External URL check (`grep -nE 'https?://' dist/index.html`): `OK: zero external URLs in dist/index.html`.
- Stale README check (`grep -nE 'swarlipi_editor\.html|०' README.md`): `OK: README clean of stale refs and Devanagari ०`.

---

## 2. Logic Chain

1. **Bug #4 & A12 (Tanpura):** `TanpuraController` isolates every start into an immutable `TanpuraSession` with its own `generation`, `oscs`, `filter`, `gain`, and `fadeTimer`. `stop()` captures only the local `session` reference and nulls `this.activeSession` immediately, so a rapid OFF→ON within 100ms creates a fresh session that the stale fade timer can never stop or disconnect. `cleanupSession()` stops & disconnects every oscillator, the lowpass `BiquadFilterNode`, and the `GainNode`. All 12 keys from `SA_KEY_OPTIONS` (incl. `B` = `246.94 Hz`), all 3 just-intonation tunings (`[0.75, 1, 1, 0.5]`, `[2/3, 1, 1, 0.5]`, `[15/16, 1, 1, 0.5]`), volume slider, `Alt+T` command, `aria-pressed`, `data-playing`, guarded `localStorage` prefs, and safe `resume().catch()` are wired and verified.
2. **Bug #1, #9, A5, A14 (File I/O):** `builtin-file-io` validates `file.size <= MAX_DOCUMENT_BYTES` before reading, runs `parseDocumentJson(raw, ctx.taals, ctx.migrations)` so invalid/malformed/XSS payloads never touch store or `localStorage`, asks confirmation via modal when replacing non-empty compositions, surfaces migration warnings via toast, resets `fileInput.value = ''`, uses a keyboard-accessible `.sr-only` `<input type="file" accept=".swarlipi,application/json,.json">`, sanitizes saved filenames with `sanitizeFilename`, removes the temporary `<a>` element cleanly, and defers `URL.revokeObjectURL` by `1000ms`.
3. **Bug #9, A7, A8 (PDF & Print):** `builtin-pdf` pairs native vector `window.print()` (`Mod+P`, `@media print`) with lazy-loaded `html2canvas-pro` + `jspdf` exporting a pure-DOM `cloneNode(true)` off-screen `1050px` `.pdf-export-stage`. It awaits `document.fonts.ready`, recalculates cross-beat `.meend-overlay` arcs at `1050px`, uses `getPdfProtectedAreas`/`getPdfPageRanges` (exact `canvas.width / containerWidth`), guards `ranges.length === 0`, fills each slice canvas `#ffffff` before `drawImage` and JPEG encoding, stamps `Swarlipi Studio` and `Page i of N` in the bottom margin, saves with `sanitizeFilename(doc.meta.title) + '.pdf'`, and always removes the stage in `finally`.
4. **Bundle Efficiency:** Dynamic `import('html2canvas-pro')` and `import('jspdf')` keep `dist/assets/index-WKyvfeqM.js` at `148.56 kB` (`42.29 kB` gzip) with zero PDF library code bundled eagerly.
5. **Docs & Test Hygiene:** `README.md` accurately documents the v2 studio, Rupak `×/0 | 2 | 3`, ASCII `0`, shortcuts, deployment, and plugin API; legacy string-sliced `tests/pdf-pagination.test.js` and `tests/modifiers.test.html` are retired.

---

## 3. Caveats

- Full live Chromium visual/E2E verification (real `html2canvas-pro` rasterization, Devanagari glyph shaping inside generated PDF, real Web Audio output, and Playwright Tiers 1–4) runs next in **M5**.
- `dist/assets/` includes jsPDF's own transitive dynamic imports (`html2canvas-BUaFRePG.js`, `purify.es-tjoRqKlB.js`, `index.es-HOmZTLGv.js`) emitted automatically by Vite; none are loaded on initial page load.
- `src/plugins/builtin-tanpura/index.ts`, `src/plugins/builtin-file-io/index.ts`, and `src/plugins/builtin-pdf/index.ts` build compact inline SVG icons via `src/ui/dom.ts` (`svg()`) directly so `src/ui/icons.ts` did not need modification outside M4 ownership.

---

## 4. Conclusion

Milestone M4 is **complete and verified**. All three built-in plugins (`builtin-tanpura`, `builtin-file-io`, `builtin-pdf`), `src/main.ts` integration, updated `README.md`, legacy test removal, and 9 new unit/DOM tests pass strict TypeScript, ESLint, Vitest (10/10 files, 59/59 tests), Vite production build (with separate lazy PDF chunks), Prettier, Service Worker syntax validation, zero executable XSS sink audit, and zero external URL check. Ready for **M5** verification wave and Playwright E2E run.

---

## 5. Verification Method

Run in `/home/antigravity/Adityatandp/Swarlipi-Studio`:
```bash
npm run typecheck && npm run lint && npm test && npm run build && npm run format
node --check dist/sw.js
grep -oE '.{0,40}(html2canvas|jspdf|jsPDF).{0,40}' dist/assets/index-*.js
ls -lh dist/assets/ | grep -iE 'html2canvas|jspdf'
grep -rnE 'innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(' src
grep -nE 'https?://' dist/index.html || echo "OK: zero external URLs"
```

**Expected:** All commands exit `0`; `10/10` test files (`59/59` tests) pass; `index-*.js` contains only dynamic `import()` paths & description strings for `html2canvas-pro`/`jspdf`; `html2canvas-pro` and `jspdf` exist as separate chunks in `dist/assets/`; `dist/sw.js` valid; zero executable XSS sinks; zero external URLs in `dist/index.html`.

**Invalidation conditions:**
- Reintroducing static imports of `html2canvas-pro` or `jspdf` into `index-*.js`.
- Removing per-session isolation or `gain.disconnect()` in `TanpuraController`.
- Reverting `URL.revokeObjectURL` to synchronous revocation or changing `.sr-only` file input to `display: none`.
- Removing `#ffffff` fill before `drawImage`/`toDataURL('image/jpeg')` or removing `ranges.length === 0` guard in `builtin-pdf`.

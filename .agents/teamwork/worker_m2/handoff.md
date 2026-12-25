# Worker M2 Handoff — Core AST, Safe v1 Migration, Taals & Plugin Kernel

**Type:** Hard Handoff (Milestone M2 Complete)
**Agent:** `worker_m2`
**Timestamp:** 2026-12-25T13:32:10Z
**Repository:** `/home/antigravity/Adityatandp/Swarlipi-Studio`

---

## 1. Observation

### 1.1 Exact Files Created (32 Files — Strict Exclusive Ownership Match)
Verified via `find src/core src/plugins tests/unit -type f | sort`:
- **Model (`src/core/model/`):** `types.ts`, `factory.ts`, `musicRules.ts`, `transliterate.ts`, `ast.ts`, `validate.ts`
- **I/O (`src/core/io/`):** `v1HtmlToAst.ts`, `migrations.ts`, `serializer.ts`, `filename.ts`, `pdfPagination.ts`
- **State (`src/core/state/`):** `events.ts`, `store.ts`
- **Registries (`src/core/registries/`):** `symbolRegistry.ts`, `taalRegistry.ts`, `commandRegistry.ts`, `exporterRegistry.ts`, `importerRegistry.ts`, `audioRegistry.ts`, `storageRegistry.ts`, `uiRegistry.ts`
- **Plugin Kernel (`src/core/plugins/`):** `types.ts`, `pluginManager.ts`
- **Barrel Export:** `src/core/index.ts`
- **Built-in Plugin:** `src/plugins/builtin-taals/index.ts`
- **Unit Tests (`tests/unit/`):** `ast.test.ts`, `validate-and-migration.test.ts`, `store.test.ts`, `taals-and-rules.test.ts`, `filename.test.ts`, `pdf-pagination.test.ts`, `plugins.test.ts` (M1's `design-shell.test.ts` untouched)

No files outside exclusive ownership (`src/styles/*`, `src/main.ts`, `index.html`, `public/*`, `README.md`, `tests/e2e/*`) were modified.

### 1.2 Issues Found & Fixed During Verification
1. **ESLint regex rules:** `src/core/io/filename.ts:27` and `tests/unit/filename.test.ts:17` triggered `no-useless-escape` (`\/` inside `[...]`) and `no-control-regex` (test assertion). Removed unnecessary escapes and switched the test assertion to a `charCodeAt(0) <= 0x1f` check.
2. **Oversized whitespace DoS edge case caught by test:** `tests/unit/validate-and-migration.test.ts` failed with `expected 'Project file is empty.' to match /maximum allowed size/i` because `serializer.ts` ran `raw.trim().length === 0` before checking `MAX_DOCUMENT_BYTES`. Fixed `src/core/io/serializer.ts` to check `raw.length > MAX_DOCUMENT_BYTES` and `textEncoder.encode(raw).byteLength > MAX_DOCUMENT_BYTES` **before** calling `raw.trim()`.
3. **Prettier formatting:** Formatted all M2 files with `npx prettier --write` (15 files updated to match `.prettierrc`).

### 1.3 Final Verification Run (After All Edits)
Command: `npm run typecheck && npm run lint && npm test && npm run format` → **exited `0`**:
- `npm run typecheck` (`tsc --noEmit`): exited `0`, zero errors.
- `npm run lint` (`eslint src tests`): exited `0`, zero errors/warnings.
- `npm test` (`vitest run`, v5.1.2):
  - `Test Files  8 passed (8)`
  - `Tests       35 passed (35)`
  - `tests/unit/design-shell.test.ts` (5 tests) — 47ms
  - `tests/unit/taals-and-rules.test.ts` (3 tests) — 22ms
  - `tests/unit/validate-and-migration.test.ts` (5 tests) — 101ms
  - `tests/unit/store.test.ts` (3 tests) — 23ms
  - `tests/unit/ast.test.ts` (6 tests) — 18ms
  - `tests/unit/plugins.test.ts` (3 tests) — 16ms
  - `tests/unit/filename.test.ts` (5 tests) — 11ms
  - `tests/unit/pdf-pagination.test.ts` (5 tests) — 11ms
- `npm run format` (`prettier --check "src/**/*.{ts,css}" "tests/**/*.ts"`): `All matched files use Prettier code style!`
- XSS sink grep check: `grep -rnE 'innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(' src/core src/plugins/builtin-taals` → `OK: zero banned sinks`.

---

## 2. Logic Chain

1. **Canonical v2 AST eliminates Bugs #1, #2, #5, #6 by construction:** `NoteNode` holds a single `alteration` (`shuddha | komal | tivra`) and single `octave` (`-2 | -1 | 0 | 1 | 2`), `BeatCell.lyric` is strictly plain `string`, `AvartanNode.meendSpans` supports cross-beat meends, and `SectionNode` supports both `'metered'` and `'freeform'` modes.
2. **Safe v1 Migration & Validation eliminates Bugs #1, A3, A5:** `v1HtmlToAst.ts` parses legacy HTML in an inert `DOMParser().parseFromString(raw, 'text/html')` document, drops full subtrees of 26 dangerous/non-notation tags (including `SCRIPT`, `STYLE`, `IFRAME`, `OBJECT`, `EMBED`, `SVG`, `MATH`, `LINK`, `META`, `TEMPLATE`, `IMG`, `VIDEO`, `AUDIO`, `FORM`, `INPUT`, `BUTTON`, `TEXTAREA`, `SELECT`), allows only `SPAN` with the 9 legacy classes (stripping all other classes/attributes), collapses nested modifier spans (`.tivra`/`.dot-above`/`.taar`, `.komal`/`.dot-below`/`.mandra`) into a single flat `NoteNode`, converts `\u00a0` to `' '`, and sanitizes lyrics/metadata with `sanitizePlainText`. `validate.ts` enforces the 5 MiB cap, rejects prototype keys (`__proto__`, `constructor`, `prototype`), validates every field/depth/bound, checks taal IDs strictly via `Map`/`TaalRegistry.has`, and defaults missing legacy `script` to `'deva'`.
3. **Immutable Store & Undo/Redo fixes Bugs #3 and #7:** `DocumentStore` clones snapshots on entry/exit (`structuredClone` with JSON fallback), caps history at 60 entries, deduplicates identical snapshots, supports `groupKey` coalescing within `debounceMs` (default 800ms) plus `flushHistoryGroup()` for blur checkpoints, and preserves metadata and section-title edits cleanly across subsequent cell Undo operations.
4. **Pure PDF Pagination & Filename Sanitizer fix Bug #9:** `pdfPagination.ts` replaces `vm` string slicing with pure TS exports using exact `canvasSize.width / containerWidth` scale (no `Math.ceil`), returning `[]` for empty/non-positive/non-finite dimensions, preserving section-header+first-row grouping (`.avartan-wrapper, .freeform-line`), and throwing `/too tall to fit/` on oversized rows. `filename.ts` strips invalid path/control chars, preserves Devanagari letters & combining marks (`\p{L}\p{M}\p{N}`), guards Windows reserved device names, trims edge separators, caps at 100 code points, and falls back to `'swarlipi_composition'`.
5. **14 Built-in Taals & Music Rules match Bhatkhande standards:** `src/plugins/builtin-taals/index.ts` registers all 14 canonical taals (`teentaal`, `ektaal`, `jhaptaal`, `rupak`, `dadra`, `keherwa`, `dhamar`, `chautaal`, `ada_chautaal`, `deepchandi`, `tilwada`, `sultaal`, `bhajani`, `jhoomra`) with typographic `×`, ASCII `0`, Rupak `{ 0: '×/0', 3: '2', 5: '3' }` + `RUPAK_NOTATION_NOTE` (citing NCERT `0 / 1 / 2` equivalence), and full Devanagari & Roman theka arrays matching `beats` length. `musicRules.ts` provides non-blocking `getAlterationHint` plus `SA_KEY_OPTIONS` (all 12 chromatic pitches incl. `B` at `246.94 Hz`).
6. **Extensible Plugin Kernel:** `PluginManager` + 8 `Map`-backed registries (`symbol`, `taal`, `command`, `exporter`, `importer`, `audio`, `storage`, `ui`) + `MigrationRegistry` provide idempotent activation, reverse-order disposal calling cleanup callbacks, and prototype-pollution safety across every lookup.

---

## 3. Caveats

- **`v1HtmlToAst.ts` relies on global `DOMParser`:** Works natively in all browsers and in Vitest's `jsdom` environment (configured in `vitest.config.ts`). Pure Node scripts without `DOMParser` would need a polyfill only when importing v1 HTML.
- **Note for M3 (`editor/` & `ui/`):**
  - Import everything cleanly from `src/core` (`src/core/index.ts`) and `BUILTIN_TAALS`/`RUPAK_NOTATION_NOTE`/`builtinTaalsPlugin` from `src/plugins/builtin-taals`.
  - Call `store.flushHistoryGroup()` on metadata/section-title input blur so separate edits become distinct Undo entries.
  - Use `countTruncatedBeats(doc, newBeats)` to drive the Taal-switch confirmation modal and `resizeDocumentTaal(doc, newTaalRef, newBeats, 'truncate' | 'reflow')` for the chosen action.
  - Note `DocumentStore.dispatch` clones input/output; avoid mutating `store.getState()` directly in place.
- **Note for M4 (`builtin-tanpura`, `builtin-file-io`, `builtin-pdf`):**
  - Reuse `SA_KEY_OPTIONS` (includes `B` at `246.94 Hz`), `sanitizeFilename`, `parseDocumentJson`/`serializeDocument`, and `getPdfProtectedAreas`/`getPdfPageRanges`.
- **Legacy `tests/pdf-pagination.test.js`:** Left untouched (not in M2 ownership); M4 can retire it now that `tests/unit/pdf-pagination.test.ts` directly imports the real TS module.

---

## 4. Conclusion

Milestone M2 is **complete and verified**. All 25 core & `builtin-taals` TypeScript modules and all 7 Vitest unit test suites pass strict TypeScript `~5.9.3`, ESLint (with zero XSS sinks), Vitest (8/8 test files, 35/35 tests), and Prettier cleanly, with zero edits outside assigned file ownership. M3 and M4 can now build directly against `src/core` and `src/plugins/builtin-taals`.

---

## 5. Verification Method

Run in `/home/antigravity/Adityatandp/Swarlipi-Studio`:
```bash
npm run typecheck && npm run lint && npm test && npm run format
find src/core src/plugins tests/unit -type f | sort
grep -rnE 'innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(' src/core src/plugins/builtin-taals || echo "OK: zero banned sinks"
```

**Expected:** Exit `0`; 8/8 test files, 35/35 tests pass; Prettier reports all matched files conform; zero banned sinks reported.

**Invalidation conditions:**
- Reintroducing `innerHTML` or plain-object bracket lookups for taal/registry IDs.
- Reintroducing `Math.ceil(containerWidth)` in `pdfPagination.ts`.
- Checking `raw.trim()` before `MAX_DOCUMENT_BYTES` in `serializer.ts`.
- Changing Rupak markers away from `{ 0: '×/0', 3: '2', 5: '3' }` or using ASCII `X` / Devanagari `०` in built-in taals.

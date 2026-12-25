# Challenger 1 Handoff — Adversarial Security & Edge-Case Stress Testing (M5)

**Type:** Hard Handoff (M5 Verification Wave Complete)
**Agent:** `challenger_m5_1`
**Timestamp:** 2026-12-25T13:49:30Z
**Repository:** `/home/antigravity/Adityatandp/Swarlipi-Studio`
**Verdict:** **`REQUEST_CHANGES`**
**Overall risk assessment:** **MEDIUM**

---

## Challenge Summary

Six executable Vitest/jsdom stress-probe suites (37 tests total including supplementary Probe 7) were staged in a `chmod 700` temp directory (`/home/antigravity/.gemini/jetski/scratch/teamwork_tmp/a0bc0e5f26f49ec492b5f2e51a073e93/teamwork_probe.0vlFC4`), executed directly against the real `src/` modules, and deleted prior to reporting. Working tree was never modified and `npm run test:e2e` was not run (port `4173` reserved for Reviewer 1).

**What held up strongly:**
- **Zero XSS execution / zero DOM injection** across all 16 malicious payloads through `v1HtmlToAst` → `renderAstFragment` and `buildPdfExportStage` (including `<script>`, `<svg onload>`, `<img onerror>`, `<math>` mXSS, `<template>`, `<noscript>`, `<iframe srcdoc>`, `<object data>`, `javascript:`, HTML entities, double-encoded entities, `class="komal __proto__ constructor"`, inline `style`/`onmouseover`, and `<span class="swara-kan"><script>`).
- **Zero `Object.prototype` pollution** (`Object.prototype.polluted === undefined`, `taal.id` strictly rejected for `__proto__`/`constructor`/`prototype`/`toString`/`hasOwnProperty`/`valueOf` in v2 and safely warned/fell back to `teentaal` in v1).
- **Exact 5 MiB UTF-8 byte cap** on multibyte Devanagari (`5,242,880` bytes → `ok: true`; `5,242,883` bytes → `ok: false`) and emoji (`5,242,881` bytes → `ok: false`).
- **Tanpura rapid OFF/ON lifecycle race fix verified:** 20 rapid 10ms cycles produced **0 leaked oscillators, 0 leaked filters, 0 leaked gains**, final session stayed alive with 4 active oscillators, double-start tears down prior session, and all 12 chromatic keys (`C`–`B`, including `B = 246.94 Hz`) × 3 tunings (`Sa–Pa`, `Sa–Ma`, `Sa–Ni`) match exact just-intonation ratios.
- **Exhaustive AST transliteration round-trip** (105 combinations across 7 pitches × 3 alterations × 5 octaves × `kan`/`group`/`meend`/`ornament`/`rest`) passed identically across `deva ↔ roman ↔ roman-compact`.
- **DocumentStore history mechanics** (100 edits capped at 60, `groupKey` coalescing + `flushHistoryGroup()` + expiry, redo truncation) passed.

---

## 1. Observation (Direct Empirical Findings)

### Probe Execution Commands & Summary
- Run 1 (`task-46`): `npx vitest run --config "$PROBE_DIR/vitest.probe.config.ts" --reporter=verbose` → 6 files, 30 tests (27 passed; 2 failed due to my typo `renderAstToFragment` instead of `renderAstFragment`, 1 failed because `expect(listener.mock.calls.length).toBe(0)` ran after `REAL_EDIT`/`undo` instead of immediately after `dispatch('ORIGINAL')` — stdout confirmed `listenerCalls=0`).
- Run 2 (`task-57`): `npx vitest run --config "$PROBE_DIR/vitest.probe.config.ts" probe1_security.test.ts probe5_store.test.ts probe7_supplement.test.ts --reporter=verbose` → exited `0`, **3/3 files, 20/20 tests passed**.
- Cleanup: `rm -rf "$BASE"` → `OK: temp probe dir deleted`.

### Confirmed Challenges & Bugs

#### [High] Challenge 1 — `DocumentStore.getState()` exposes mutable internal reference, corrupting state, snapshot dedup, and `history[0]`
- **File:** `src/core/state/store.ts:74,81-83`
- **Assumption challenged:** `DocumentStore` is immutable and prevents callers from corrupting internal state/history.
- **Direct empirical output (`probe5_store.test.ts` 5d):**
  ```text
  [5d after direct mutation] store.getState().meta.title="MUTATED_DIRECTLY"
  [5d dispatch back to ORIGINAL] listenerCalls=0 title="MUTATED_DIRECTLY"
  [5d undo to history[0]] title="MUTATED_DIRECTLY" (expected "ORIGINAL")
  ```
- **Why it happens:** `getState()` returns `this.current` directly without cloning or deep-freezing, and the constructor stores the same object reference in `this.history[0].doc` (`doc: cloned` instead of `cloneDocument(cloned)`).
- **Blast radius:** Any plugin or UI consumer that accidentally mutates a field on `store.getState()` silently corrupts live state, desyncs `this.currentSnapshot` (breaking snapshot deduplication so dispatching back to `'ORIGINAL'` fires `0` listeners), and permanently corrupts `history[0]`.
- **Mitigation:** Store `cloneDocument(cloned)` in `history[0]` (matching `reset()`), and either return `cloneDocument(this.current)` from `getState()` or deep-freeze stored snapshots in dev/test (with explicit immutability contract in docs).

#### [High] Challenge 2 — Unbounded recursion stack overflow in `domToAst` (depth 2000 crashes with `RangeError`)
- **File:** `src/editor/domToAst.ts:128-312` (and `src/core/io/v1HtmlToAst.ts:157-258` lacks a depth guard too)
- **Assumption challenged:** Deeply nested DOM / HTML trees are parsed safely without stack overflow DoS.
- **Direct empirical output (`probe1_security.test.ts` 1a/1a2/1a3 & `probe7_supplement.test.ts` 7a):**
  ```text
  [7a jsdom DOMParser actual depth for 5000 nested spans] depth=5000
  [1a v1HtmlToAst depth=5000] threw=no astLen=1
  [1a2 sanitizePlainText depth=5000] threw=no out="hello"
  [7a domToAst d=1500] threw=no
  [1a3 domToAst depth=2000] threw=RangeError: Maximum call stack size exceeded astLen=-1
  ```
- **Blast radius:** Deeply nested `<span>` DOM (e.g. crafted paste/extension DOM mutation) crashes `domToAst()` with an uncaught `RangeError`. While `v1HtmlToAst` survived 5000 in V8, it has no explicit depth cap and can still overflow on smaller mobile JS stacks (Safari/iOS WebKit) or deeper trees.
- **Mitigation:** Add an explicit `MAX_DOM_DEPTH` guard (or iterative stack walker) in `domToAst`, `walkInlineNodes`, and `extractSafeTextFromNodes`.

#### [Medium] Challenge 3 — `transliterateTextValue` silently fails to transliterate single-letter `S R G M P D N` (and lowercase `s r g m p d n`)
- **File:** `src/core/model/transliterate.ts:47-78,145-148`
- **Assumption challenged:** Live transliteration converts single-letter Roman compact swaras inside `TextNode`s.
- **Direct empirical output (`probe4_ast_resize.test.ts` 4b):**
  ```text
  [4b text="S R G M P D N"] -> {"deva":[{"kind":"text","value":"S R G M P D N"}],"roman":[{"kind":"text","value":"S R G M P D N"}],"roman-compact":[{"kind":"text","value":"S R G M P D N"}]}
  [4b text="s r g m p d n"] -> {"deva":[{"kind":"text","value":"s r g m p d n"}],"roman":[{"kind":"text","value":"s r g m p d n"}],"roman-compact":[{"kind":"text","value":"s r g m p d n"}]}
  [4b bug check] 'S'->deva=[{"kind":"text","value":"S"}] 's'->deva=[{"kind":"text","value":"s"}]
  ```
- **Why it happens:** Line 146 calls `TOKEN_TO_PITCH.get(token.toUpperCase())`, but `TOKEN_TO_PITCH` only contains lowercase keys (`'s'`, `'r'`, `'g'`, `'m'`, `'p'`, `'d'`, `'n'`).
- **Blast radius:** Any standalone `TextNode` containing Roman compact swara tokens fails to transliterate when switching scripts. (Note: `NoteNode`s work fine — 105/105 round-trips passed.)
- **Mitigation:** Change line 146 from `token.toUpperCase()` to `token.toLowerCase()` (or add guard if lowercase should remain untransliterated: check `token === token.toUpperCase()` then look up `token.toLowerCase()`).

#### [Medium] Challenge 4 — `resizeDocumentTaal` wipes all beats on `NaN` and throws `RangeError` on `Infinity`
- **File:** `src/core/model/ast.ts:303,494`
- **Assumption challenged:** `Math.max(1, Math.floor(newBeatCount))` safely clamps invalid beat counts.
- **Direct empirical output (`probe4_ast_resize.test.ts` 4c & `probe7_supplement.test.ts` 7d):**
  ```text
  [4c NaN beats truncate] beats.length=0
  [4c countTruncatedBeats(NaN)] {"affectedSections":0,"affectedAvartans":0,"affectedBeats":0,"hasContent":false}
  [7d negative beats] beats.length=1
  [7d Infinity beats] threw=RangeError: Invalid array length
  ```
- **Blast radius:** Passing `NaN` (e.g., from an unvalidated custom taal input) causes `countTruncatedBeats` to report `hasContent: false` and `resizeDocumentTaal(..., 'truncate')` to silently delete every beat in every metered avartan (`beats.length = 0`). Passing `Infinity` throws `RangeError`.
- **Mitigation:** Reject or guard non-finite `newBeatCount` (`if (!Number.isFinite(newBeats) || newBeats < 1)`) before calling `Math.floor`.

#### [Medium] Challenge 5 — `getPdfPageRanges` splits overlapping and near-start straddling protected areas
- **File:** `src/core/io/pdfPagination.ts:166-181`
- **Assumption challenged:** Backing up before a straddling protected area never splits another protected area.
- **Direct empirical output (`probe3_pdf_pagination.test.ts` 3f & 3g):**
  ```text
  [3f overlapping areas] ranges=[{"start":0,"end":748},{"start":748,"end":1500}] cut=748 splitArea1=true
  [3g near-start straddle] ranges=[{"start":0,"end":500},{"start":500,"end":1000}] cut=500 split=true
  ```
- **Why it happens:**
  - `3f`: After sorting by `top`, `area1={740..760}` does not straddle `end=1000`, so the loop moves to `area2={750..1050}`, sets `end = 750 - 2 = 748`, and `break`s without re-checking `area1` — splitting `area1` in half.
  - `3g`: `area={1..500.5}` (height `499.5 <= 500`) straddles `end=500`, but `proposed = Math.max(0, 1 - 2) = 0` fails `proposed > start`, so it silently splits at `500`.
- **Blast radius:** If a standalone `.pdf-protect` overlaps a `.section-block` header/row (or a row fills ~99.8% of a page starting within `cutGap` of page top), PDF export slices straight through the protected element.
- **Mitigation:** Merge overlapping `normalizedAreas` before pagination, and if `proposed <= start`, fall back to `area.top` (without `cutGap`) when `area.top > start`.

#### [Medium] Challenge 6 — Pre-validation CPU/memory DoS in `migrateV1ToV2` (2.36s for 10,000 spans before `128`-beat cap rejects it)
- **File:** `src/core/io/migrations.ts:101-135`
- **Assumption challenged:** Legacy v1 file bounds are rejected quickly via `MAX_BEATS_PER_AVARTAN = 128`.
- **Direct empirical output (`probe1_security.test.ts` 1e & `probe7_supplement.test.ts` 7c):**
  ```text
  [1e v1 sparse swaras & large array (5000)] ok=false ms=863.1 err=sections[0].avartans[0].beats exceeds maximum beat count (128).
  [7c v1 10000 spans DoS] ok=false ms=2361.5 err=sections[0].avartans[0].beats exceeds maximum beat count (128).
  ```
- **Blast radius:** A crafted v1 `.swarlipi` file well under 5 MiB containing tens of thousands of `<span class="komal">रे</span>` entries in one avartan freezes the browser main thread for multiple seconds running `DOMParser` before `validateV2Document` rejects it.
- **Mitigation:** Enforce `MAX_SECTIONS` (200), `MAX_AVARTANS_PER_SECTION` (1000), and `MAX_BEATS_PER_AVARTAN` (128) at the top of `migrateV1ToV2` before invoking `v1HtmlToAst` or `sanitizePlainText`.

#### [Medium] Challenge 7 — `TanpuraController.start()` leaks oscillators, filter, and gain if `createOscillator()` throws mid-loop
- **File:** `src/plugins/builtin-tanpura/index.ts:318-353`
- **Assumption challenged:** Node creation in `start()` cannot partially leak Web Audio nodes.
- **Direct empirical output (`probe6_tanpura.test.ts` 6d):**
  ```text
  [6d createOscillator throw@2] threw=Error: Oscillator #2 creation failed leakedOscs=2 leakedFilters=1 leakedGains=1 isPlaying=false
  ```
- **Mitigation:** Wrap node creation in `try/catch` and stop/disconnect any already-created `oscs`, `filter`, and `gain` before rethrowing or calling `onError`.

#### [Low/Medium] Challenge 8 — `TanpuraController` stale `resume()` rejection emits spurious error toast while a newer session is playing
- **File:** `src/plugins/builtin-tanpura/index.ts:373-382`
- **Direct empirical output (`probe6_tanpura.test.ts` 6e):**
  ```text
  [6e stale resume reject] session2Playing=true spuriousErrors=["Audio playback was blocked by the browser. Click Tanpura again to enable sound."]
  ```
- **Mitigation:** Guard `this.onError?.(...)` with `if (this.activeSession === session)` inside the `resume().catch()` handler.

#### [Low/Medium] Challenge 9 — Residual validation hardening gaps in `validate.ts`
- **File:** `src/core/model/validate.ts:28,306,338,482-497,566-573,599,648,663-668`
- **Direct empirical output (`probe1_security.test.ts` 1c & 1c2 & 1e):**
  - Own keys `"__proto__"`, `"constructor"`, `"prototype"` are preserved verbatim inside `doc.extensions`, `doc.preferences`, `cell.annotations`, `ornament.params` (`hasProtoOwn=true`, though `Object.prototype.polluted === undefined`).
  - `doc.preferences.showThekaRow = "yes-not-bool"` passes validation (`ok=true`).
  - `validateTaalDefinition` accepts `id: 'toString'` (`ok=true`).
  - `validateV2Document` accepts `taal: { id: 'teentaal', custom: { id: 'other_taal', beats: 1, ... } }` where `custom.id !== taal.id`.
  - `validateV2Document` accepts `beats.length = 100` in 16-beat `teentaal` with `warnings=[]`.
- **Mitigation:** Strip `FORBIDDEN_KEYS` when copying open-ended metadata/extensions/annotations/params/preferences objects; validate boolean preference fields; expand `FORBIDDEN_KEYS` or validate taal ID charset (`/^[a-zA-Z0-9_-]+$/`); warn or reject `custom.id !== taal.id` and `beats.length > expectedBeats`.

#### [Low] Challenge 10 — `sanitizeFilename` edge cases
- **File:** `src/core/io/filename.ts:43,60-75`
- **Direct empirical output (`probe2_filename.test.ts` & `probe7_supplement.test.ts` 7b):**
  - `'X' + 'का'.repeat(250)` → `lastCodePoint="क"` (splits a Devanagari consonant+matra akshara across code-point 100).
  - `'CON.' + 'a'.repeat(400)` → `len=105` (appending `_file` after slicing exceeds `MAX_FILENAME_LENGTH = 100`).
  - `sanitizeFilename('', '../../evil')` → `"../../evil"` (caller-supplied `fallback` is not sanitized).
- **Mitigation:** Prefer `Intl.Segmenter` grapheme-cluster truncation when available, trim to `MAX_FILENAME_LENGTH - 5` before appending `_file`, and sanitize `fallback` if untrusted.

#### [Low] Challenge 11 — `hasDocumentContent` misses `meta.notes`, `meta.form`, `meta.keySa`, `meta.tempoBpm`
- **File:** `src/plugins/builtin-file-io/index.ts:18-34`
- **Direct empirical output (`probe7_supplement.test.ts` 7f):**
  ```text
  [7f hasDocumentContent with meta.notes only] detected=false
  ```
- **Mitigation:** Include `meta.notes`, `meta.form`, `meta.keySa`, and `meta.tempoBpm` checks in `hasDocumentContent`.

#### [Low] Challenge 12 — `DROP_SUBTREE_TAGS` in `v1HtmlToAst.ts` omits `NOEMBED` and `XMP`
- **File:** `src/core/io/v1HtmlToAst.ts:5-32`
- **Direct empirical output (`probe1_security.test.ts` 1b):**
  ```text
  [1b noembed] dangerousTags=0 dangerousAttrs=0 html="&lt;img src=x onerror=\"alert(1)\"&gt;सा" plain="<img src=x onerror=\"alert(1)\">सा"
  [1b xmp] dangerousTags=0 dangerousAttrs=0 html="&lt;script&gt;alert(1)&lt;/script&gt;रे" plain="<script>alert(1)</script>रे"
  ```
- **Mitigation:** Add `'NOEMBED'`, `'NOFRAMES'`, `'XMP'`, `'PLAINTEXT'` to `DROP_SUBTREE_TAGS` (safe today against XSS, prevents raw HTML string leakage into notation text).

---

## Stress Test Results Table

| Probe | Expected | Actual | Result |
|---|---|---|---|
| 1a `v1HtmlToAst` depth 500–5000 | No crash | `threw=no` (`depth=5000` DOM verified) | PASS (needs depth guard for Safari/mobile) |
| 1a2 `sanitizePlainText` depth 5000 | No crash | `threw=no`, `out="hello"` | PASS |
| 1a3 `domToAst` depth 2000 | No crash | `RangeError: Maximum call stack size exceeded` | **FAIL (High)** |
| 1b 16 XSS payloads → `renderAstFragment` | 0 dangerous tags/attrs | 0 dangerous tags/attrs (`noembed`/`xmp` leak escaped text) | PASS (Low hygiene note) |
| 1b2 HTML entity double-pass | Rendered as text node | `&lt;img src=x onerror=alert(1)&gt;` | PASS |
| 1c Proto-pollution in `taal.id` / v1 / nested maps | No proto pollution | Global clean; own `__proto__` keys retained in nested maps; non-bool pref accepted | PASS (security) / **FAIL (Low/Med hardening)** |
| 1c2 `validateTaalDefinition` | Rejects bad ids | Rejects `__proto__`; accepts `toString` & mismatched `custom.id` | **FAIL (Low/Med)** |
| 1d 5 MiB UTF-8 Devanagari & Emoji | Exact byte cap | `5242880` ok, `5242883` rejected, emoji `5242881` rejected | PASS |
| 1e Malformed arrays/nulls/octaves/beats/AST depth | Rejected cleanly | All v2 malformed rejected; `beats: 100` in 16-beat taal accepted w/ 0 warnings | PASS (minor warning gap) |
| 7c v1 10,000 HTML spans in 1 avartan | Fast rejection | Rejected after **2,361.5 ms** | **FAIL (Medium DoS)** |
| 2 Filename sanitizer (34 cases + 7b) | Cross-OS safe, Devanagari intact | Reserved/traversal/empty/ZWSP/Devanagari good; offset-1 grapheme split, `CON.` len=105, unsanitized `fallback` | PASS (core) / **FAIL (Low edge cases)** |
| 3a–3e PDF pagination extreme/bad/100 rows/oversized | Exact, contiguous, throws on oversized | All exact, 0 splits on 100 rows, throws `/too tall to fit/` | PASS |
| 3f Overlapping protected areas | Zero splits | `cut=748` splits `area1={740..760}` | **FAIL (Medium)** |
| 3g Near-start straddling area | Zero splits | `cut=500` splits `{1..500.5}` | **FAIL (Medium)** |
| 4a 105 AST round-trips | Identical | 105/105 exact | PASS |
| 4b `transliterateTextValue` single letters | Transliterates `S R G M P D N` | Returns `S R G M P D N` unchanged in all 3 scripts | **FAIL (Medium)** |
| 4c `resizeDocumentTaal` 16→7, 7→16, 12→14, empty, Alaap | Preserves Alaap & reflow beats | All valid cases PASS; `NaN` wipes beats to `0`, `Infinity` throws `RangeError` | PASS (valid) / **FAIL (Medium NaN/Inf)** |
| 5a–5c Store 100-edit cap, `groupKey` + flush, redo truncate | Exact cap=60 & stack ops | All PASS | PASS |
| 5d Mutating `getState()` return value | Does not corrupt store | Corrupts `this.current`, breaks dedup (`listenerCalls=0`), corrupts `history[0]` | **FAIL (High)** |
| 6a–6c Tanpura 20 rapid cycles, double-start, 12 keys × 3 tunings | 0 leaks, exact freqs incl. `B=246.94` | 0 leaked oscs/filters/gains; all 12×3 exact | PASS |
| 6d Tanpura `createOscillator` throw@2 | Clean rollback | Leaks 2 oscs, 1 filter, 1 gain | **FAIL (Medium)** |
| 6e Tanpura stale `resume()` reject | No toast for dead session | Emits error toast while session 2 is playing | **FAIL (Low/Med)** |
| 6f `loadTanpuraPrefs` poisoned JSON | Safe fallback | All safe | PASS |
| 7e `buildPdfExportStage` XSS titles | Zero injected tags | 0 tags, `textContent` matches verbatim | PASS |
| 7f `hasDocumentContent` with `meta.notes` | Returns `true` | Returns `false` | **FAIL (Low)** |

---

## 2. Logic Chain
1. All primary security guarantees claimed by M2–M4 (XSS elimination, prototype-pollution immunity for `Object.prototype`, 5 MiB UTF-8 byte enforcement, Tanpura 20-cycle race safety, exact `B = 246.94 Hz`, and PDF `canvas.width / containerWidth` scaling) were independently verified and held up.
2. However, adversarial testing empirically uncovered 2 High-severity edge defects (`DocumentStore.getState()` mutability/history corruption and `domToAst` stack overflow at depth 2000), 5 Medium-severity defects (`transliterateTextValue` single-letter lookup bug, `resizeDocumentTaal` `NaN`/`Infinity`, `getPdfPageRanges` overlapping/near-start splits, `migrateV1ToV2` pre-cap DoS, `TanpuraController.start()` mid-loop leak), and 5 Low/Medium hardening items.
3. Each finding is directly reproduced with minimal, high-signal fixes available; therefore the appropriate verdict is **`REQUEST_CHANGES`** before final M5 production sign-off.

---

## 3. Caveats & Unchallenged Areas

## Unchallenged Areas
- **Playwright E2E / live Chromium rendering** — out of scope for Challenger 1 (port `4173` reserved for Reviewer 1). Real browser `html2canvas-pro` rasterization, Devanagari glyph shaping inside exported PDFs, Service Worker offline lifecycle, and mobile touch targets were not tested here.
- **Live Web Audio API hardware output** — probed using fake `AudioContext` matching Web Audio API interfaces; real browser autoplay policies and audible timbre were not verified here.
- **`CellController` interactive IME/caret/pointer selection & `GridView` keyboard navigation** — live UI/DOM interaction flows belong to Reviewer 1 / E2E / Challenger 2 (Musician Expert).
- **Real Safari/WebKit stack depth limit** — Node V8 stack size is larger than mobile WebKit; `v1HtmlToAst` may overflow at lower depths than 5000 on mobile Safari.
- **Note on `resizeSectionReflow` cross-beat meends:** When reflowing `16→7`, a cross-beat `meendSpan` spanning beat `5→8` (crossing the new row boundary at beat `7`) is silently dropped (`meendsRow1=undefined`). Flagged as an informational UX caveat (no crash).

---

## 4. Conclusion
**Verdict: `REQUEST_CHANGES`.** Fix at minimum the two High findings (`DocumentStore.getState()` snapshot/history isolation and recursion depth guards in `domToAst`/`v1HtmlToAst`) and the five Medium findings (`transliterateTextValue` uppercase lookup bug, `resizeDocumentTaal` `NaN`/`Infinity` guard, `getPdfPageRanges` overlapping/near-start handling, `migrateV1ToV2` pre-check array limits, and `TanpuraController.start()` mid-loop node cleanup). Address the Low/Medium hardening items if convenient in the same pass.

---

## 5. Verification Method
To independently reproduce any finding:
1. Run a Vitest script (with `environment: 'jsdom'`) importing directly from `src/core`, `src/editor/domToAst`, `src/editor/astRenderer`, `src/plugins/builtin-taals`, `src/plugins/builtin-tanpura`, `src/plugins/builtin-file-io`, and `src/plugins/builtin-pdf`.
2. Verify each specific reproduction:
   - `store.getState().meta.title = 'MUTATED'` then dispatch back to original title → assert listener count `> 0` and undo returns original title (fails today).
   - Build 2000 nested `<span class="komal">` DOM elements and pass to `domToAst()` → throws `RangeError` today.
   - `transliterateAst([{ kind: 'text', value: 'S R G M P D N' }], 'deva')` → returns unchanged `'S R G M P D N'` today.
   - `resizeDocumentTaal(doc, { id: 'x' }, NaN, 'truncate')` → returns `beats.length === 0` today; `Infinity` throws `RangeError`.
   - `getPdfPageRanges({ width: 1000, height: 1500 }, 1000, 1000, [{ top: 740, bottom: 760 }, { top: 750, bottom: 1050 }])` → cuts at `748` today.
   - `parseDocumentJson` with 10,000 `<span class="komal">रे</span>` entries in v1 `swaras` → takes ~2.36s before rejection today.
   - `TanpuraController.start()` with `createOscillator` throwing on call #2 → leaks 2 oscs, 1 filter, 1 gain today.
3. Invalidated when all cited files pass their respective assertions above without regressions in `npm test` (`vitest run`).

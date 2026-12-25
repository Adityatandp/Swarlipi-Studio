## 2026-12-25T13:56:11Z
You are **Worker R2-A** (Core, Security, Storage, Tanpura, File I/O & Service Worker Remediation) for Swarlipi-Studio.

Exclusive File Ownership:
- `src/core/**`
- `src/plugins/builtin-tanpura/**`
- `src/plugins/builtin-file-io/**`
- `src/plugins/builtin-storage/**`
- `public/sw.js`
- `tests/unit/**`

Exact Fixes Required:
1. `public/sw.js`: `{ ignoreVary: true }`, `event.waitUntil(cache.put(...).catch(() => {}))`, offline fallback `Response`, optional `credentials: 'same-origin'` on precache.
2. `src/core/state/store.ts`: Clone returned state from `getState()`, store independent clone in `history[0]`, preserve snapshot dedup, update `tests/unit/store.test.ts`.
3. `src/core/model/transliterate.ts`: `TOKEN_TO_PITCH.get(token.toLowerCase())` (line ~146).
4. `src/core/model/ast.ts`: Guard `resizeDocumentTaal` (and `countTruncatedBeats`) against NaN/Infinity/invalid beat count.
5. `src/core/io/pdfPagination.ts`: Merge overlapping/touching protected intervals before slicing and handle near-start straddling areas cleanly.
6. `src/core/io/v1HtmlToAst.ts` & `src/core/io/migrations.ts`: Explicit `MAX_AST_DEPTH` (64) recursion guard + `NOEMBED`/`XMP` (and `NOFRAMES`/`PLAINTEXT`) in `DROP_SUBTREE_TAGS`; enforce `MAX_BEATS_PER_AVARTAN = 128` + section/avartan caps BEFORE parsing legacy HTML beat strings.
7. `src/core/model/validate.ts`: Cap `freeformLines`, deep-strip forbidden prototype keys (`__proto__`, `constructor`, `prototype`), validate `preferences` booleans, validate `divisions` positive finite integers, guard `custom.id === taal.id` & disallow prototype keys like `toString`, warn when `beats.length > expectedBeats`.
8. `src/plugins/builtin-tanpura/index.ts`: Cleanup partially created nodes on throw in `start()`, gate `resume().catch(...)` on `this.activeSession === session`.
9. `src/core/io/filename.ts`, `src/plugins/builtin-file-io/index.ts`, `src/plugins/builtin-storage/index.ts`: sanitize `fallback`, grapheme-safe truncation at 100, reserved suffix within 100; expand `hasDocumentContent()`; forward `errorMessage` in `storage:status` event payload.
10. Verification: `npm run typecheck && npm run lint && npx vitest run tests/unit && npm run format` and `node --check public/sw.js`. Write `handoff.md` and report via `send_message`.

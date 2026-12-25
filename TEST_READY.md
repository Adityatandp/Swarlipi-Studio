# Swarlipi-Studio — E2E Test Suite Ready (`TEST_READY.md`)

**Status:** AUTHORED & STATICALLY VERIFIED (**Browser execution awaits M3/M4 UI completion**)  
**Date:** 2026-12-25T13:29:30Z  
**Track:** Independent E2E Testing Track (opaque-box, requirement-driven)  
**Infrastructure Doc:** `TEST_INFRA.md`

## Suite Summary

Total: **48 Playwright E2E tests across 4 files** (all resilient ARIA/role/label selectors centralized in `tests/e2e/helpers.ts`).

| File | Tier | Test Count | Focus |
|------|------|------------|-------|
| `tests/e2e/helpers.ts` | Shared | — | Centralized semantic locators, all 14 Bhatkhande taal specs, 12 chromatic Tanpura keys, Web Audio lifecycle probe, v1 legacy & malformed/XSS fixture builders, style-signature & filename assertions |
| `tests/e2e/tier1-features.spec.ts` | Tier 1 | 16 | Offline shell & self-hosted fonts, core + extended Raga metadata, 14 taals & optional Theka row, sections (presets/rename/min-1/Alaap), line ops, beat nav & `Enter` guard, script switching (`अ`/`Sa`/`S`), modifiers, ornaments & Clear Cell, Undo/Redo, auto-save reload, v2 `.swarlipi` save/open, Tanpura (`C`–`B`, `Sa–Pa`/`Sa–Ma`/`Sa–Ni`, volume, `aria-pressed`, `Alt+T`), Print/PDF controls, modals & toast, PWA manifest & SW |
| `tests/e2e/tier2-boundaries.spec.ts` | Tier 2 | 22 | 8 malformed/XSS `.swarlipi` upload rejections, legacy v1 HTML→canonical AST upgrade, multi-char Roman typing across both modifier orders (`komal+taar`/`taar+komal`/`tivra+taar`/`taar+tivra`), stacked modifier click-order invariance & toggle-off & mutual exclusivity, flexbox space gap (`> 0px`), musical validity toast, lyric cell markup/modifier-leak guard, rich HTML paste sanitization, `Ctrl+Shift+Z` Redo & in-cell Undo isolation, metadata/section undo history, Taal-switch truncation confirm & Cancel, filename sanitization, Tanpura rapid OFF/ON race + `GainNode.disconnect()` probe, a11y + `390×844` mobile layout & toast non-overlap, offline SW reload |
| `tests/e2e/tier3-combinations.spec.ts` | Tier 3 | 5 | Modifier × Script round-trip transliteration, Taal Reflow × Undo/Redo × Auto-save reload, Section edits × Line duplicate/move × `.swarlipi` save/open, `@media print` parity checks, dense 4-note Chaugun beat with `Kan`+`Group`+`Andolan`+`Meend` zero vertical clipping |
| `tests/e2e/tier4-scenarios.spec.ts` | Tier 4 | 5 | **Scenario 1**: Raga Yaman (Teentaal 16, `× 2 0 3`, `म॑`, Mandra/Taar, stacked `म॑ं`, Kan, Meend, Chaugun, Tanpura `C#`, PDF export). **Scenario 2**: Raga Bhairavi (Rupak 7, `×/0 2 3`, Komal, Komal+Mandra, Tanpura `B` 246.94 Hz + rapid toggle, validity hint). **Scenario 3**: Raga Bhairav (Ektaal 12) + Puriya Dhanashri line + Roman multi-char typing + Undo/Redo + Taal Cancel + `:/` title round-trip + malformed file rejection. **Scenario 4**: Unmetered Free-Time Alaap + Theka row + Mobile `390×844`. **Scenario 5**: Legacy v1 upgrade → edit → save v2 → reopen → print check |

## Static Verification Results (Completed)

Executed in `/home/antigravity/Adityatandp/Swarlipi-Studio`:

| Command | Result |
|---------|--------|
| `npm run typecheck` | PASS (exit code 0, zero TS errors under `strict: true` + `noUncheckedIndexedAccess`) |
| `npx eslint tests/e2e` | PASS (exit code 0, zero errors, zero warnings; zero banned DOM HTML APIs) |
| `npx prettier --check "tests/e2e/**/*.ts"` | PASS (`All matched files use Prettier code style!`) |
| `npx playwright test --list` | PASS (`Total: 48 tests in 4 files`) |

## Execution Status (Pending M3/M4)

Per milestone sequencing, the full editor UI (`src/editor/*`, `src/ui/*`, `src/plugins/builtin-*`) is still being implemented in M3/M4. Therefore, **browser execution (`npm run test:e2e`) was intentionally NOT run yet** and awaits M3/M4 completion.

Once M3 and M4 are merged and built, execute:

```bash
npm run build && npm run test:e2e
```

If any visible button wording shifts slightly during M3/M4 UX review, adjust only the centralized locators inside `tests/e2e/helpers.ts`.

## Ownership & Cleanliness

- Created/modified strictly owned files: `TEST_INFRA.md`, `tests/e2e/helpers.ts`, `tests/e2e/tier1-features.spec.ts`, `tests/e2e/tier2-boundaries.spec.ts`, `tests/e2e/tier3-combinations.spec.ts`, `tests/e2e/tier4-scenarios.spec.ts`, `TEST_READY.md`.
- Zero modifications to `src/`, `index.html`, `package.json`, `public/`, or `tests/unit/`.

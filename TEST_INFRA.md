# Swarlipi-Studio — E2E Test Infrastructure (`TEST_INFRA.md`)

## Purpose

This document describes the independent, **opaque-box, requirement-driven Playwright E2E test suite** for Swarlipi-Studio. The suite verifies real user workflows in a real Chromium browser against the production Vite build served by `vite preview`, derived directly from:

- `ORIGINAL_REQUEST.md` (bug review findings #1–#10 and polish items)
- `PROJECT.md` (Feature Inventory, Authoritative Bhatkhande Notation Rules, Bug Traceability Matrix)
- `.agents/teamwork/spec_miner_musician_1/handoff.md` (§3 Authoritative Taal & Grammar Specification, §7 Three Realistic Acceptance Test Scripts)

The E2E suite runs in parallel with M2–M4 implementation and does **not** import internal `src/` modules.

## Directory Layout

```text
tests/e2e/
├── helpers.ts                  # Centralized accessible locators, fixtures, Web API probes & assertions
├── tier1-features.spec.ts      # Core feature coverage (offline shell, metadata, 14 taals, editor, audio, I/O, PWA)
├── tier2-boundaries.spec.ts    # Security (XSS/malformed), legacy v1 import, regressions, a11y, mobile, offline reload
├── tier3-combinations.spec.ts  # Pairwise cross-feature combos (script×marks, taal reflow×undo×reload, print, dense beats)
└── tier4-scenarios.spec.ts     # Real-world musician acceptance scenarios (Yaman, Bhairavi, Bhairav/Puriya Dhanashri, Alaap, v1 upgrade)
```

## Runtime & Tooling Configuration

- **Config**: `playwright.config.ts`
- **Base URL**: `http://127.0.0.1:4173`
- **Web Server**: `npm run preview -- --port 4173 --strictPort` (`reuseExistingServer` enabled outside CI)
- **Browser Detection**: Reuses pre-installed Playwright Chromium (`/opt/ms-playwright/...`) or `/usr/bin/google-chrome` (or `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`).
- **Isolation**: Every test runs in a fresh isolated `BrowserContext` (`fullyParallel: true`) with clean `localStorage` and no shared mutable state.
- **No Temp Leaks**: File upload tests pass in-memory `Buffer` payloads via Playwright `setInputFiles`; download inspections read streams/paths via Playwright's managed `Download` lifecycle.

## Selector & Resilience Strategy

All DOM lookups are centralized inside `createAppLocators(page)` in `tests/e2e/helpers.ts`.

- **Primary selectors**: Semantic ARIA roles and accessible names (`getByRole`, `getByLabel`, `getByPlaceholder`, visible bilingual English/Devanagari labels).
- **Documented DOM/CSS contracts**: Style/geometry checks (e.g., canonical `::before`/`::after` modifier stacking, flexbox space collapse, overflow clipping, print media chrome hiding) reference the documented public contracts in `src/styles/notation.css` and `src/styles/print.css` (`.swara-note[data-alteration][data-octave]`, `.cell-swara`, `.cell-lyric`, `.cell-symbol`, `.cell-theka`, `.swara-kan`, `.swara-group`, `.swara-meend`, `.swara-ornament`, `.studio-header`, `.keypad-dock`, `.toast-container`).
- **Adjustment Rule**: If exact visible button wording shifts slightly during M3/M4 UX review, update only `tests/e2e/helpers.ts` — test specs remain clean and readable.

## Test Tiers & Coverage Map

| Tier | File | Scope |
|------|------|-------|
| Tier 1 | `tier1-features.spec.ts` | Offline shell & self-hosted fonts, metadata & collapsible Raga strip, 14 built-in taals & optional theka row, section presets/rename/min-1/Alaap, line add/duplicate/move/delete, beat editing & keyboard nav, script switching (`अ`/`Sa`/`S`), modifiers & ornaments, Undo/Redo, auto-save reload, `.swarlipi` save/open round-trip, Tanpura drone (12 keys incl. `B`, tunings, volume, `Alt+T`), PDF/Print controls, modals & toast, PWA manifest & SW registration. |
| Tier 2 | `tier2-boundaries.spec.ts` | Malformed & XSS `.swarlipi` rejection, legacy v1 nested HTML import, multi-char Roman typing across both modifier orders, stacked modifier click-order invariance & toggle-off, flexbox space gap (`> 0px`), musical validity toast (`Komal` on `Sa`/`Pa`, `Tivra` on `Ga`), lyric cell guards & pending modifier leak prevention, rich HTML paste sanitization, `Ctrl+Shift+Z` Redo & in-cell Undo isolation, metadata/section undo history, Taal-switch truncation confirm & Cancel, cross-OS filename sanitization, Tanpura rapid OFF/ON race (`< 100ms`) & `GainNode.disconnect()` probe, ARIA/a11y audit, `390×844` mobile layout & toast non-overlap, offline reload via Service Worker. |
| Tier 3 | `tier3-combinations.spec.ts` | Modifier × Script round-trip transliteration (`Deva → Roman → Compact → Deva`), Taal Reflow × Undo/Redo × Auto-save reload, Section edits × Line Duplicate/Move × `.swarlipi` Save/Open, Print media emulation (`@media print`) verifying hidden chrome/dots/white bg/wrapped metadata/intact marks, Combined ornaments (`Kan` + `Group` + `Andolan` + `Meend`) in dense 4-note Chaugun beat without vertical clipping. |
| Tier 4 | `tier4-scenarios.spec.ts` | **Scenario 1**: Raga Yaman (Teentaal 16, `× 2 0 3`, `म॑`, Mandra/Taar, stacked `म॑ं`, Kan, Meend, Dugun/Chaugun, Lyrics, Tanpura `C#`, PDF trigger). **Scenario 2**: Raga Bhairavi (Rupak 7, `×/0 2 3`, Komal, Komal+Mandra, Tanpura `B` 246.94 Hz + rapid toggle, validity warning). **Scenario 3**: Raga Bhairav (Ektaal 12, `× 0 2 0 3 4`, Roman multi-char typing, Puriya Dhanashri Komal+Tivra+Tivra-Taar line, Roman→Deva live toggle, Mukhda + Undo/Redo, Taal-switch Cancel, `.swarlipi` round-trip with `:/` title, malformed file rejection). **Scenario 4**: Unmetered Free-Time Alaap + Theka reference row + Mobile `390×844` workflow. **Scenario 5**: Legacy v1 `.swarlipi` upgrade → edit → save v2 → reopen → print media verification. |

## Known Non-Deterministic Variances

- **Audio hardware output**: Headless Chromium lacks physical audio speakers and may hold `AudioContext` in `suspended` state without user gesture variance; Tanpura tests assert observable UI state (`aria-pressed`, key/tuning/volume controls, persistence), console cleanliness, and Web Audio node lifecycle (`start`/`stop`/`disconnect`) via a standard `AudioContext` browser API probe.
- **File download paths**: Playwright stores downloaded files under managed ephemeral paths; tests inspect `download.suggestedFilename()` and file contents rather than hardcoded paths.
- **PDF binary bytes**: Client PDF generation embeds timestamps/metadata; E2E tests verify trigger accessibility, download completion / non-empty `.pdf` header (`%PDF-`), and `@media print` DOM/style invariants via `page.emulateMedia({ media: 'print' })`.
- **Service Worker activation timing**: SW registration occurs on `window.load` in production builds (`npm run preview`); offline reload tests explicitly wait for `navigator.serviceWorker.ready` and controller activation before simulating offline failure.

## Commands

```bash
# Typecheck, lint & format check E2E tests (safe before M3/M4 UI completion)
npm run typecheck
npm run lint
npx prettier --check "tests/e2e/**/*.ts"

# List discovered tests without executing browser runs
npx playwright test --list

# Full E2E run (requires completed M3/M4 build)
npm run build && npm run test:e2e

# Run a single tier
npx playwright test tests/e2e/tier2-boundaries.spec.ts
```

# Project: Swarlipi-Studio (Production Redesign)

## Vision & Goals
Redesign **Swarlipi-Studio** from a monolithic, CDN-dependent single-file HTML editor into a **bug-free, accessible, offline-capable, scalable production web app** for writing Hindustani classical music (**Bhatkhande**) notation — validated by an expert musician user and architected with typed plugin/registry seams so future undecided features can be added without rewriting core.

## Architecture
- **Stack**: Vanilla TypeScript (`strict: true`) + Vite + Vanilla CSS Design System (no Tailwind Play CDN, no unpinned runtime CDNs, zero inline event handlers, zero `innerHTML`).
- **Fonts**: Self-hosted `@fontsource/inter` (UI/Latin) + `@fontsource/noto-sans-devanagari` (Devanagari) for deterministic offline & Linux CI rendering.
- **Core Data Model**: Versioned **v2 `SwarlipiDocument`** + canonical flat **Swara AST** (`note`, `rest`, `kan`, `group`, `meend`, `ornament`, `text`; plain-text `lyric`; `metered` and `freeform` Alaap section modes). Single canonical `alteration` (`shuddha | komal | tivra`) and `octave` (`-2 | -1 | 0 | 1 | 2`) per `NoteNode` eliminates duplicate wrapping, order-dependent mark flips, XSS, and lyric pollution by construction.
- **Backward Compatibility**: Inert `DOMParser` allowlist v1→v2 HTML-to-AST importer for legacy `.swarlipi` files (handling `komal`, `tivra`, `dot-above`/`taar`, `dot-below`/`mandra`, `swara-group`, `swara-meend`, `swara-kan`, stripping all unknown/dangerous tags & attributes) plus `localStorage` migration from `swarlipi_studio_v3_autosave` to `swarlipi_studio_v4_doc`.
- **Extensibility (Plugin/Registry Kernel)**: `SwarlipiPlugin` + `PluginContext` exposing `SymbolRegistry`, `TaalRegistry`, `CommandRegistry`, `ExporterRegistry`, `ImporterRegistry`, `AudioRegistry`, `StorageRegistry`, `UIExtensionRegistry`, and `SchemaMigrationRegistry`. Future undecided features (playback synth, MIDI, MusicXML, SVG/PNG export, custom taal builder, raga helper, Paluskar/Staff notation, themes, cloud sync, transposition) attach cleanly as isolated plugins.
- **Audio**: Web Audio API Tanpura drone with all 12 chromatic keys `C`–`B` (including `B` `246.94 Hz`), just-intonation tunings `Sa–Pa`, `Sa–Ma`, `Sa–Ni`, volume control, `Alt+T` toggle, `aria-pressed`, generation-token stop race fix, double-start guard, `GainNode` disconnect, `audioCtx.resume()` handling, and persisted settings.
- **PDF & Print**: Dual strategy:
  1. Primary vector print/PDF via `@media print` (`print.css`) with crisp white background, hidden chrome/placeholders/selection/input borders, zero scroll clipping, and `break-inside: avoid`.
  2. Direct `.pdf` download via lazy-loaded (`import()`) `html2canvas-pro` + `jspdf` using an off-screen `1050px` fixed-width stage, `document.fonts.ready`, exact `canvas.width / containerWidth` scale, `#ffffff` canvas fill before JPEG, empty-`ranges` guard, static wrapped metadata header, and `Page i of N` footer.
- **PWA & Deployment**: Real `public/manifest.webmanifest`, local SVG/PNG icons (`192`, `512`, `maskable`, `apple-touch-icon`), versioned `public/sw.js` with Vite-generated precache asset list (including self-hosted WOFF2 fonts), `.github/workflows/deploy.yml` deploying `dist/` to GitHub Pages, `base: './'`.
- **Visual Design**: Calm, high-legibility Hindustani classical manuscript aesthetic — warm ivory/parchment paper (`#fdfbf7`, `#faf6f0`), deep charcoal ink (`#231b16`), classic maroon accent (`#7a1f2d`), subtle saffron highlight (`#b45309`), crisp hairline rules, refined tactile toolbar/keypad, responsive desktop & mobile layouts.

## Authoritative Bhatkhande Notation Rules
1. **Rupak markers**: `{ 0: '×/0', 3: '2', 5: '3' }` (Bhatkhande *Kramik Pustak Malika* standard; tooltip/legend notes NCERT `0/1/2` equivalence).
2. **Sam & Khali symbols**: Typographic **`×`** (`U+00D7`) for Sam, **ASCII `0`** for Khali consistently across UI, `TAALS`, `README.md`, and PDF.
3. **14 Built-in Taals**: `teentaal`, `ektaal`, `jhaptaal`, `rupak`, `dadra`, `keherwa`, `dhamar`, `chautaal`, `ada_chautaal`, `deepchandi`, `tilwada`, `sultaal`, `bhajani`, `jhoomra` (with optional **Theka Bols** reference row toggle).
4. **Canonical Click-Order-Invariant Vertical Stacking**:
   - Above base swara (inner → outer): Tivra vertical hairline tick → Taar dot (or Ati-Taar double dot) → Ornament mark (`~`/`≈`/etc.) → Meend arc.
   - Below base swara (inner → outer): Komal horizontal bar → Mandra dot (or Ati-Mandra double dot) → Matra Group crescent (*Ardhachandra*).
   - Crisp CSS geometry replaces tall `।` (`U+0964`) and oversized `•` (`U+2022`).
5. **Musical Validity Rules**: Mutual exclusivity (`komal` ↔ `tivra`, `mandra`/`ati-mandra` ↔ `taar`/`ati-taar` via single canonical AST slots). Non-blocking gentle toast hint when applying `komal` to `Sa`/`Pa`/`Ma` or `tivra` to non-`Ma`.
6. **Script Modes & Live Transliteration**: Segmented pill `अ` (Devanagari: `सा रे ग म प ध नि`) | `Sa` (Roman Full) | `S` (Roman Compact) showing active script and non-destructively transliterating the whole sheet from AST.

## Feature Inventory (Complete — Every Item Assigned)
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Build, Tooling & CI | Vite + TS + ESLint + Prettier + Vitest + Playwright configs, GitHub Pages deploy workflow | M1 | survey_2 |
| 2 | Vanilla CSS Design System | Tokens, base, layout, notation (canonical Bhatkhande marks, non-clipping cells, block editable flow), print.css (`@media print` parity with PDF) | M1 | survey_2, musician, A1, A7 |
| 3 | Self-Hosted Fonts & Icons | `@fontsource/inter`, `@fontsource/noto-sans-devanagari`, inline SVG icon helper module | M1 | survey_2 |
| 4 | Offline PWA Shell | `manifest.webmanifest`, local SVG/PNG icons, `public/sw.js` + Vite precache manifest plugin | M1 | survey_2, orig_req, A2 |
| 5 | v2 Document Schema & Swara AST | Typed AST (`note`, `rest`, `kan`, `group`, `meend`, `ornament`, `text`), `metered`/`freeform` sections, extended metadata | M2 | survey_2, musician |
| 6 | Runtime Validator & v1 HTML→AST Importer | Strict schema validator (5MB cap, non-empty sections/avartans, `Object.hasOwn` taal guard, `script` default) + inert `DOMParser` allowlist sanitizer | M2 | orig_req #1, A3, A5 |
| 7 | DocumentStore & Undo/Redo History | Immutable history covering cells, metadata, section titles, taal changes, line ops; `EventBus`; debounced meta commits | M2 | orig_req #3/#7 |
| 8 | Plugin Kernel & Registries | `SwarlipiPlugin`, `PluginContext`, 8 registries + `MigrationRegistry` + plugin dispose | M2 | survey_2 |
| 9 | 14 Built-in Taals & Rupak/Sam/Khali | `builtin-taals` with `×`, ASCII `0`, Rupak `×/0 \| 2 \| 3`, optional theka bols | M2 | musician, orig_req |
| 10 | AST Transliterator & Musical Rules | Devanagari ↔ Roman Full ↔ Roman Compact conversion, canonical note pitch inference, musical validity hints | M2 | musician |
| 11 | Cross-OS Filename Sanitizer | Strip invalid path chars (`/\:*?"<>\|` + control chars), preserve Devanagari, handle whitespace-only fallback | M2 | orig_req #9 |
| 12 | Zero-`innerHTML` AST Renderer & DOM Parser | One-way `astRenderer.ts` + live `domToAst.ts` + safe `dom.ts` helpers | M3 | orig_req #1/#5/#6, A1 |
| 13 | Cell Controller, Caret, IME & Paste | Caret-safe multi-char Roman typing, synchronous `compositionend`, `composingSwara` reset, plain-text paste, `Enter` guard, no trailing spaces | M3 | orig_req #2/#8, A10, A11, A18 |
| 14 | Row-Locked Keyboard & Touch Navigation | `ArrowLeft`/`ArrowRight` in row, `ArrowUp`/`ArrowDown` Swara↔Lyric, clean `Tab` order, accessible touch targets | M3 | musician, orig_req |
| 15 | Virtual Keypad & Expanded Ornaments | Komal, Tivra, Taar, Mandra, Ati-Taar, Ati-Mandra, Kan (leading/trailing, modifier-aware, non-destructive), Group, Cross-beat Meend (SVG overlay), Khatka `( )`, Andolan `~`, Gamak `≈`, `ऽ`, `-`, Clear Cell | M3 | musician, orig_req #5/#6, A4, A9, A17 |
| 16 | Sections, Free-Time Alaap & Line Actions | 10 section presets, free-time Alaap mode, duplicate/insert/move up/down/delete line (visible on touch & focus-within, unclipped) | M3 | musician, orig_req, A6 |
| 17 | Metadata Header & Taal-Switch Safety | Core fields + collapsible Raga metadata strip (Thaat, Aaroh, Avaroh, Pakad, Vadi/Samvadi, Samay, Scale/Sa, Form, BPM) + Taal-switch confirmation modal (Cancel / Truncate undoable / Reflow) | M3 | musician, orig_req #10 |
| 18 | Accessible UI Chrome, Modals & Toasts | `<html lang="en">` + `lang="hi"` cells, ARIA dialog/focus-trap/Esc/backdrop, `<label for>`, `aria-label`, timer-safe toast (`role="status"`, mobile-safe position), accurate Shortcuts modal | M3 | orig_req, A15, A16 |
| 19 | Safe Auto-Save & `v3→v4` Migration | `LocalStorageAdapter` with debounced write, timer-safe badge, truthful quota/error state, non-destructive v3 migration | M3 | orig_req, A13 |
| 20 | Tanpura Drone (`builtin-tanpura`) | `C`–`B` incl. `B` (`246.94 Hz`), `Sa–Pa`/`Sa–Ma`/`Sa–Ni`, volume slider, `Alt+T`, `aria-pressed`, generation-token stop race fix, `GainNode` disconnect, persisted prefs | M4 | orig_req #4, musician, A12 |
| 21 | `.swarlipi` File I/O (`builtin-file-io`) | Save v2 with deferred `URL.revokeObjectURL`, Open v1/v2 with unsaved-work confirm & strict validation, accessible file input (`accept=".swarlipi,application/json,.json"`) | M4 | orig_req #1/#9, A5, A14 |
| 22 | Dual PDF Export (`builtin-pdf`) | Vector `@media print` + lazy `html2canvas-pro`/`jspdf` off-screen `1050px` stage, `document.fonts.ready`, exact scale math, white canvas fill, empty `ranges` guard, wrapped metadata, `Page i of N`, optional notation legend | M4 | orig_req #9, musician, A7, A8 |
| 23 | Documentation (`README.md`) | Fix `०`/`0` & stale `swarlipi_editor.html`, document build/dev/test/deploy & plugin extension guide | M4 | orig_req |
| 24 | Independent E2E Suite (Tiers 1–4) | Requirement-driven Playwright E2E covering all features, boundaries, pairwise combos, and musician Test Scripts 1–3 + offline SW + mobile viewport | E2E Track | dual-track |
| 25 | Full Verification & Musician Live QA | 2 Reviewers + 2 Challengers (incl. live Musician Expert user driving app) + Forensic Auditor (binary veto) | M5 | project pattern |

## Bug Traceability Matrix (Must All Be Fixed & Tested)
- **Original High**: #1 (XSS & unvalidated files), #2 (multi-mod caret drop & `typingModifierSpan` stale), #3 (`Ctrl+Shift+Z` redo & global Undo hijacking cell), #4 (Tanpura 320ms race, leak, missing `B`).
- **Original Medium**: #5 (`insertKanNote`/`applyNotationWrap` lyric & range guards), #6 (duplicate modifier wrap & flipped `tivra`/`taar` stacking), #7 (metadata & section title undo history), #8 (paste sanitization), #9 (PDF clipping, `Math.ceil` scale, empty `ranges`, JPEG white bg, sync `revokeObjectURL`, filename sanitize), #10 (silent Taal-switch truncation).
- **Original Low**: overlapping toast/autosave timers, `<html lang>`, modal ARIA/Esc/backdrop, `<label for>`, icon `aria-label`, cell `role="textbox"` + beat `aria-label`, delete-line visibility on touch/focus, accurate shortcuts modal, unpinned CDNs & missing PWA icons/SW, `compositionend` `setTimeout(...,0)`, README `०` vs `0` & `swarlipi_editor.html`, Rupak `×/0 | 2 | 3`, fragile string-sliced tests.
- **Explorer 1 Additional (A1–A18)**: A1 (Flexbox space collapse in `.cell-swara`), A2 (offline Tailwind crash), A3 (`TAALS` prototype lookup & `confirmNewSheet` crash), A4 (pending modifier leak from lyric cell), A5 (`openProjectFile` empty sections / missing script / silent discard), A6 (`delLineBtn` clipped by `overflow-x-auto`), A7 (`@media print` parity), A8 (`document.fonts.ready` & clipped `<input>` metadata in PDF), A9 (`onpointerdown` selection preservation on all keypad buttons), A10 (`composingSwara` stuck `true`), A11 (Undo button vs `Ctrl+Z` + `Enter` creating `<div>`/`<br>`), A12 (Tanpura double-start, `resume()`, persistence, Ma/Ni), A13 (quota/error badge honesty + debounce), A14 (accessible file input + mobile `accept`), A15 (ARIA polish on buttons/toast/toolbar/inputs), A16 (mobile toast overlap), A17 (`insertKanNote` overwriting selected swara), A18 (punctuation wrapping, `execCommand`/`\u00a0`, fixed `height: 54px` clipping).

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Tooling, Design System & PWA Shell | `package.json`, configs, self-hosted fonts, `src/styles/*`, `public/*`, `.github/workflows/deploy.yml` | none | DONE (worker_m1: build/typecheck/lint/test/format pass) |
| M2 | Core AST, Safe v1 Migration, Taals & Plugin Kernel | `src/core/*`, `src/plugins/builtin-taals/*`, `tests/unit/*` | M1 | DONE (worker_m2: 25 modules, 35/35 tests pass) |
| M3 | AST-Backed Editor, Accessible UI, Storage & Ornaments | `src/editor/*`, `src/ui/*`, `src/plugins/builtin-notation/*`, `src/plugins/builtin-storage/*`, `src/main.ts`, `tests/dom/*` | M2 | DONE (worker_m3: 18 files, 50/50 tests pass, build 402ms) |
| M4 | Tanpura, File I/O, Dual PDF Export & Docs | `src/plugins/builtin-tanpura/*`, `src/plugins/builtin-file-io/*`, `src/plugins/builtin-pdf/*`, `README.md`, remove legacy test hacks / migrate unit tests | M3 | DONE (worker_m4: 59/59 tests pass, lazy PDF chunks verified) |
| E2E | Independent E2E Test Suite (Tiers 1–4) | `tests/e2e/*`, `TEST_INFRA.md`, `TEST_READY.md` (opaque-box from requirements + Musician Test Scripts 1–3) | M1 (runs parallel to M2–M4) | AUTHORED (48 tests; executing in M5 verification wave) |
| M5 | Verification Wave, Live Musician QA & Final Sign-off | Run full suite + 2 Reviewers + 2 Challengers (incl. live Musician Expert user) + Forensic Auditor + fix any gaps | M4, E2E | IN_PROGRESS |

## Interface Contracts
- `src/core/model/types.ts`: Exports `ScriptMode` (`'deva' | 'roman' | 'roman-compact'`), `SwaraPitch`, `SwaraAlteration` (`'shuddha' | 'komal' | 'tivra'`), `OctaveOffset` (`-2 | -1 | 0 | 1 | 2`), `OrnamentId`, `SwaraInline`, `BeatCell`, `AvartanNode`, `SectionNode` (`mode: 'metered' | 'freeform'`), `DocumentMeta`, `TaalDefinition`, `TaalRef`, `SwarlipiDocument` (`schemaVersion: 2`).
- `src/core/io/serializer.ts`: `parseDocumentJson(raw: string, taals: TaalRegistry) => { ok: true; doc: SwarlipiDocument; warnings: string[] } | { ok: false; error: string }`, `serializeDocument(doc: SwarlipiDocument) => string`.
- `src/core/io/pdfPagination.ts`: `getPdfProtectedAreas(...)` and `getPdfPageRanges(canvasSize, containerWidth, pageHeightPx, protectedAreas)` — pure exported TS functions tested directly by Vitest (no `vm` slicing!).
- `src/core/plugins/types.ts`: `SwarlipiPlugin` & `PluginContext` with typed registries (`commands`, `symbols`, `taals`, `exporters`, `importers`, `audio`, `storage`, `ui`, `migrations`), `store`, `selection`, `events`, `toast()`.
- `src/core/state/store.ts`: `DocumentStore` with `getState()`, `dispatch(action, opts?: { history?: 'push' | 'replace' | 'none'; groupKey?: string })`, `undo()`, `redo()`, `canUndo()`, `canRedo()`, `subscribe()`.

## Code Layout
```text
Swarlipi-Studio/
├── index.html                        # Clean Vite shell (no CDNs, no inline JS/handlers)
├── package.json
├── tsconfig.json
├── vite.config.ts                    # base: './', sw precache manifest plugin
├── vitest.config.ts
├── playwright.config.ts              # reuses /opt/ms-playwright / google-chrome
├── eslint.config.js
├── README.md
├── .github/workflows/deploy.yml
├── public/
│   ├── manifest.webmanifest
│   ├── sw.js
│   └── icons/                        # icon.svg, icon-192.png, icon-512.png, icon-maskable-512.png, apple-touch-icon.png
├── src/
│   ├── main.ts
│   ├── styles/                       # tokens.css, base.css, layout.css, notation.css, print.css
│   ├── core/
│   │   ├── model/                    # types.ts, factory.ts, validate.ts, ast.ts, transliterate.ts, musicRules.ts
│   │   ├── io/                       # v1HtmlToAst.ts, migrations.ts, serializer.ts, filename.ts, pdfPagination.ts
│   │   ├── state/                    # store.ts, events.ts
│   │   ├── registries/               # symbolRegistry.ts, taalRegistry.ts, commandRegistry.ts, exporterRegistry.ts,
│   │   │                             # importerRegistry.ts, audioRegistry.ts, storageRegistry.ts, uiRegistry.ts
│   │   └── plugins/                  # types.ts, pluginManager.ts
│   ├── editor/                       # astRenderer.ts, domToAst.ts, selection.ts, cellController.ts, gridView.ts, meendOverlay.ts
│   ├── ui/                           # dom.ts, icons.ts, header.ts, metadataBar.ts, keypad.ts, modal.ts, toast.ts, shortcuts.ts
│   └── plugins/
│       ├── builtin-notation/
│       ├── builtin-taals/
│       ├── builtin-storage/
│       ├── builtin-tanpura/
│       ├── builtin-file-io/
│       └── builtin-pdf/
└── tests/
    ├── unit/                         # Vitest pure logic tests
    ├── dom/                          # Vitest + jsdom editor/modifier/accessibility tests
    └── e2e/                          # Playwright E2E suite (Tiers 1–4)
```

# Explorer 2 Handoff — Environment, Tooling & Scalable Architecture

**Executive Summary:** The environment supports a full modern TypeScript + Vite + Vitest + Playwright pipeline with Chrome 158 and pre-installed Playwright Chromium binaries (`/opt/ms-playwright`), plus live npm registry access. Replacing the single-file CDN-dependent `index.html` with a **Vanilla TypeScript + Vite** modular application featuring a **Vanilla CSS design system**, **v2 typed Swara AST** (with strict inert DOMParser v1 HTML-to-AST migration and zero `innerHTML`), **Plugin/Registry architecture**, **self-hosted fonts**, **dual vector+client PDF export**, and **real offline PWA** resolves every existing bug and creates a clean foundation for undecided future features.

---

## 1. Observation

### 1.1 Development & Runtime Environment
Commands executed in `/home/antigravity/Adityatandp/Swarlipi-Studio`:

| Component | Observed Value / Output |
|---|---|
| Node.js | `v22.23.5` |
| Package managers | `npm 12.2.2`, `pnpm 12.21.0`, `yarn 1.22.22`, `npx 12.2.2` |
| Python / Git | `Python 3.12.16`, `git version 2.56.1` |
| System Chrome | `/usr/bin/google-chrome` → `Google Chrome 158.0.8127.36` |
| Playwright | `/opt/pyenv/shims/playwright` → `Version 1.65.2`; `PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright` |
| `/opt/ms-playwright` binaries | `chromium-1255/chrome-linux64/chrome`, `chromium_headless_shell-1255`, `firefox-1572`, `webkit-2388`, `ffmpeg-1013` |
| Global npm packages | `chrome-devtools-mcp@1.10.1`, `chromedriver@157.0.2`, `corepack@0.36.0`, `eslint@10.15.0`, `jest@30.5.2`, `mocha@12.0.3`, `pm2@7.1.2`, `pnpm@12.21.0`, `prettier@3.10.1`, `yarn@1.22.22` |
| Local Hindi/Devanagari fonts (`fc-list :lang=hi`) | `FreeSans`, `FreeSerif`, `FreeMono`, `Unifont` — **`Noto Sans Devanagari` is NOT installed locally** (only `Noto Sans CJK` / `Noto Serif CJK` are present) |
| npm registry reachability | HTTP `200` for `vite`, `typescript`, `vitest`, `@fontsource/inter`, `@fontsource/noto-sans-devanagari`, `jspdf`, `html2canvas-pro`, `vite-plugin-pwa`, `@playwright/test` |
| `npm view` latest versions | `vite@8.4.6`, `typescript@7.1.2`, `vitest@5.1.2`, `jsdom@31.3.0`, `@fontsource/inter@5.3.2`, `@fontsource/noto-sans-devanagari@5.3.2`, `jspdf@4.2.1`, `html2canvas-pro@2.7.0`, `lucide@1.96.0`, `@playwright/test@1.66.1`, `eslint@10.17.0`, `@typescript-eslint/parser@8.77.0` |

### 1.2 Repository & Git Baseline
- Root files: `index.html` (1,554 lines / 63,305 bytes), `README.md` (41 lines / 2,460 bytes), `tests/modifiers.test.html` (172 lines / 9,419 bytes), `tests/pdf-pagination.test.js` (54 lines / 1,974 bytes). No `package.json`, no `tsconfig.json`, no `.github/` directory.
- Git: branch `main`, remote `https://github.com/Adityatandp/Swarlipi-Studio.git`, 8 commits (`9ecc652` through `cec8cf2`).
- Baseline test command: `node --test tests/pdf-pagination.test.js` → exited `0`, `3/3` passed (`182.11ms`).

### 1.3 External Dependencies, CDNs & Build/Deployment Coupling in `index.html` and `README.md`
- `index.html:2`: `<html lang="hi">` wrapping a primarily English UI.
- `index.html:14`: inline `data:application/manifest+json` manifest with no `icons`, no `scope`, no `id`, and no service worker anywhere in the file.
- `index.html:17`: `<script src="https://cdn.tailwindcss.com"></script>` (Tailwind Play CDN, unpinned, no SRI, runtime JIT).
- `index.html:20`: `<script src="https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js"></script>` (no SRI; fails offline with toast at line 1389).
- `index.html:23-25`: Google Fonts CDN loading `Inter` (400–700) and `Noto Sans Devanagari` (400–700).
- `index.html:27-55`: Inline `tailwind.config` defining theme tokens: `parchment` (`#fdfbf7`, `#faf6f0`, `#f0e7d8`, `#dfd3c3`), `maroon` (`#8c2d19`, `#7a1f2d`, `#5a1620`), `saffron` (`#d97706`, `#b45309`).
- `index.html:57-374`: 317 lines of Vanilla CSS already driving the core notation layout (`.avartan-grid`, `.beat-cell`, `.komal`, `.tivra`, `.dot-above/.taar`, `.dot-below/.mandra`, `.swara-group`, `.swara-meend`, `.swara-kan`, `.keypad-dock`, `.pdf-export-mode`, `@media print`, `@page { size: A4 landscape; margin: 10mm; }`).
- `index.html:400-587, 804, 812`: Extensive inline `onclick`/`onchange`/`oninput`/`onpointerdown` handlers bound to global functions (incompatible with strict CSP).
- `index.html:410-422`: `#tanpuraKey` lists `C` (`130.81`) through `A#` (`233.08`), omitting `B` (`246.94`).
- `index.html:608-617`: `TAALS` presets (`teentaal`, `ektaal`, `jhaptaal`, `rupak` `{ 0: '0', 3: '1', 5: '2' }`, `dadra`, `keherwa`, `deepchandi`, `bhajani`); `STORAGE_KEY = 'swarlipi_studio_v3_autosave'` (line 621).
- `index.html:1204`: `swaraDiv.innerHTML = av.swaras[b] || '';` — direct raw HTML injection sink; `index.html:880, 884, 1108, 1222` also read/write raw `innerHTML`.
- `index.html:1296-1330`: `saveProjectFile` revokes object URL synchronously right after `a.click()` (line 1303); `openProjectFile` only checks `loaded && Array.isArray(loaded.sections)` (line 1314) before overwriting `state` and persisting to `localStorage`.
- `index.html:1356`: `getPdfPageRanges` divides by `Math.ceil(containerWidth)` instead of `containerWidth`. Line 1421 draws slices onto a transparent canvas before JPEG encoding. Line 1182/1185 applies `overflow-x-auto` + `min-w-[660px]`, clipping narrow-viewport exports.
- `index.html:1474-1534`: `stopTanpura` clears shared `tanpuraOscs` inside an untracked `320ms` `setTimeout` and never disconnects `tanpuraGain`.
- `index.html:1537-1545`: global `keydown` handler captures `Ctrl+Z` without checking `!e.shiftKey` and hijacks native in-cell undo.
- `README.md:7`: live site is `https://adityatandp.github.io/Swarlipi-Studio/`. Lines 33–40 currently deploy directly from `main` `/ (root)` with "No build command is required."

### 1.4 Existing Tests
- `tests/pdf-pagination.test.js`: uses `node:test` + `node:vm` to slice exact 4-space-indented strings (`'    function getPdfProtectedAreas('` to `'    async function exportToPDF()'`) from `index.html`. Any refactor or formatting change breaks it.
- `tests/modifiers.test.html`: browser-only iframe harness calling `w.eval(...)` on globals and clicking `button[onclick="applyModifier('...')"]`. No CLI runner or CI integration.

---

## 2. Logic Chain

1. **Why redesign into a modular Vite + TypeScript app instead of patching `index.html`:** The user explicitly requested redesign if required, long-term scalability for undecided future features, fixing all bugs, and a production web app. In a single 1,554-line HTML file relying on global variables, inline `onclick` handlers, and raw HTML strings in `state`, every new feature compounds XSS risk, caret/IME regressions, and untestability (Observations §1.3, §1.4).
2. **Why Vanilla TypeScript + Vite beats React/Preact for this editor:** `contentEditable` with Devanagari IME composition (`compositionstart`/`compositionend`), `Selection`/`Range` preservation across toolbar clicks, and virtual keypad insertion is notoriously fragile under Virtual DOM reconciliation. Vanilla TypeScript avoids VDOM fighting, keeps core bundle size minimal, has zero framework churn, and cleanly supports future framework islands inside Plugin `PanelDescriptor.render(container)` slots if complex drawers/dashboards are later needed.
3. **Why replace Tailwind Play CDN with a Vanilla CSS Design System:** Tailwind Play CDN is unpinned, emits runtime overhead, breaks offline PWA usage, and duplicates styling concerns when 317 lines of Vanilla CSS already power the core notation engine (Observation §1.3). Extracting CSS custom properties (`--color-parchment-*`, `--color-maroon-*`, `--color-saffron-*`, spacing, typography, dark/print themes) gives strict offline reliability, themeability via the plugin registry, and full control over Bhatkhande diacritic positioning.
4. **Why self-host `@fontsource/inter` and `@fontsource/noto-sans-devanagari`:** External Google Fonts fail offline and cannot be relied on in headless Linux CI where `Noto Sans Devanagari` is absent (Observation §1.1). Self-hosting guarantees deterministic Devanagari glyph shaping across CI screenshots, client PDFs, and offline PWAs.
5. **Why replace HTML strings with a canonical v2 Swara AST + inert `DOMParser` v1 importer:** Storing raw HTML strings (`av.swaras[b]`) is the root cause of stored XSS (Bug #1), order-dependent stacked modifier CSS bugs (Bug #6), duplicate wrapping (Bug #6), multi-char Roman typing drops (Bug #2), and the inability to implement future features (transposition, audio playback, MIDI, MusicXML, SVG export). A flat canonical AST (`alteration` + `octave` + `pitch`/`raw`) paired with a strict allowlist `DOMParser` importer makes XSS structurally impossible while preserving backward compatibility with existing `.swarlipi` files and `swarlipi_studio_v3_autosave`.
6. **Why Playwright E2E tests should reuse existing Chromium:** `/usr/bin/google-chrome` (158) and `/opt/ms-playwright/chromium-1255` are already present (Observation §1.1), while `@playwright/test` latest is `1.66.1`. Configuring `executablePath` / `channel` avoids redundant multi-hundred-MB browser downloads during CI/local verification.
7. **Why GitHub Pages deployment must be updated cleanly:** Because the site currently deploys from `main` `/ (root)` (Observation §1.3), introducing a Vite build requires `base: './'` (or `/Swarlipi-Studio/`) in `vite.config.ts` and a `.github/workflows/deploy.yml` GitHub Actions workflow deploying `dist/` to GitHub Pages, plus updated `README.md` instructions.

---

## 3. Caveats

- **Read-only scope:** No files were modified and no packages were installed. Peer-dependency resolution for `typescript@7.1.2` + `vite@8.4.6` + `vitest@5.1.2` + `eslint@10.17.0` was **not** tested live via `npm install`. When bootstrapping Milestone 1, verify peer compatibility (if `eslint`/`@typescript-eslint` or `vite` tools require TS 5.x, pin `typescript@^5.9` until plugins support TS 7).
- **Notation domain decisions deferred to Music Expert / Explorer 1:** Exact musical conventions — e.g., Rupak symbols (`0 / 2 / 3` vs `0 / 1 / 2`), Sam symbol (`×` vs `X`), Khali (`0` vs `०`), whether `S/R/G/M/P/D/N` case-sensitivity or shortcuts are expected, and exact Bhatkhande ornament visuals — should be reconciled with the music-expert explorer/subagent. The proposed `TaalRegistry` and `SymbolRegistry` accommodate any choice declaratively without core changes.
- **No browser test run executed:** Browser rendering, real Devanagari OS IME behavior (macOS/Windows/Android Gboard), and `html2canvas-pro` output size/speed were not benchmarked in this read-only phase.
- **Cloud/auth/backend:** Not assumed; `StorageAdapter` cleanly supports adding cloud sync later without pulling in backend dependencies now.

---

## 4. Conclusion — Production Architecture & Milestone Plan

### 4.1 Stack Comparison & Recommendation

| Criterion | **Vanilla TypeScript + Vite (Recommended)** | Preact + Vite | React + Vite |
|---|---|---|---|
| `contentEditable` / Devanagari IME / caret control | **Excellent** — direct DOM control, zero VDOM reconciliation fighting | Fair — still needs `useRef` escape hatches | Fair — heaviest friction with IME & `Selection` |
| Initial core JS bundle (gzip, excl. fonts/lazy PDF) | **~20–35 KB** | ~30–45 KB | ~55–80 KB |
| Runtime dependency surface & churn | **Minimal** (0 UI framework deps) | Small | Medium–Large |
| Testability | **Excellent** — pure `core/` runs in Node/Vitest; DOM tests use jsdom; E2E uses Playwright | Good | Good |
| Future complex UI panels (settings, library, sync) | Clean via Plugin `render(container)` slots (can mount Preact islands later if ever needed) | Built-in | Built-in |
| Onboarding / maintainability | Very clean with strict TS modules & typed registries | Clean | Very familiar |

**Decision:** **Vanilla TypeScript + Vite + Vanilla CSS Design System**.

**Recommended `package.json` dependencies:**
- **Runtime (tiny, bundled):**
  - `@fontsource/inter` (weights 400, 500, 600, 700 — subset `latin`)
  - `@fontsource/noto-sans-devanagari` (weights 400, 500, 600, 700 — subset `devanagari`)
- **Runtime (lazy-loaded via dynamic `import()` ONLY on client PDF click):**
  - `html2canvas-pro`
  - `jspdf`
- **Dev Dependencies:**
  - `vite`
  - `typescript` (verify peer compat with `eslint` / `vitest`; pin `5.9.x` if TS `7.1.x` triggers peer mismatches)
  - `vitest`
  - `jsdom`
  - `@playwright/test` (configure `executablePath` to `/opt/ms-playwright/chromium-1255/chrome-linux64/chrome` or `/usr/bin/google-chrome` when available to skip downloading browsers)
  - `eslint`, `prettier`, `@types/node` (optional: `typescript-eslint`)

> **Icons:** Use a small internal `src/ui/icons.ts` module of crisp inline SVG helpers (created via `document.createElementNS`, zero extra dependency, zero CSP issues, instant offline loading).

**Recommended `package.json` scripts:**
```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview --port 4173",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "lint": "eslint src tests",
    "format": "prettier --check \"src/**/*.{ts,css}\" \"tests/**/*.ts\""
  }
}
```

---

### 4.2 Zero-HTML-Injection Data Model: Versioned Document Schema & Swara AST (v2)

**Core invariant:** `innerHTML` is banned in application code (enforce via ESLint `no-restricted-syntax` / `no-unsanitized`). Every DOM node is built via `createElement` + `createTextNode` + `dataset.*` attributes.

```ts
// src/core/model/types.ts
export type ScriptMode = 'deva' | 'roman';
export type SwaraPitch = 'S' | 'R' | 'G' | 'M' | 'P' | 'D' | 'N';
export type SwaraAlteration = 'shuddha' | 'komal' | 'tivra';
export type OctaveOffset = -2 | -1 | 0 | 1 | 2;

export interface DocumentMeta {
  title: string;
  raga: string;
  laya: string;
  composer: string;
  tempoBpm?: number;
  keySa?: string;        // e.g. 'C', 'C#', 'D', ..., 'B'
  notes?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TaalDefinition {
  id: string;
  name: string;
  beats: number;
  vibhags: number[];                 // 0-based indices where vibhag bars start
  symbols: Record<number, string>;   // e.g. { 0: 'X', 4: '2', 8: '0', 12: '3' }
  theka?: string[];                  // optional bols for future generator/playback
  builtin?: boolean;
}

export interface TaalRef {
  id: string;
  custom?: TaalDefinition;           // embedded snapshot for portable custom taals
}

export interface NoteNode {
  kind: 'note';
  id?: string;
  pitch?: SwaraPitch;                // canonical pitch for transpose/audio/MIDI
  raw: string;                       // exact display/editing text (e.g. 'रे', 'Re', 'R')
  alteration: SwaraAlteration;       // single canonical slot -> never duplicates!
  octave: OctaveOffset;              // single canonical slot -> deterministic mark stacking!
  extraModifiers?: string[];         // future registry modifiers (e.g. 'kampit', 'andolan')
}

export interface RestNode {
  kind: 'rest';
  symbol: '-' | 'ऽ' | string;
}

export interface KanNode {
  kind: 'kan';
  note: NoteNode;
}

export interface GroupNode {
  kind: 'group';
  style: 'ardhachandra' | 'tuple';
  division?: number;
  children: SwaraInline[];
}

export interface MeendNode {
  kind: 'meend';
  spanId?: string;                   // reserved for future cross-beat meend arcs
  children: SwaraInline[];
}

export interface OrnamentNode {
  kind: 'ornament';
  ornamentId: string;                // resolved via Symbol/Ornament Registry
  params?: Record<string, unknown>;
  children: SwaraInline[];
}

export interface TextNode {
  kind: 'text';
  value: string;                     // whitespace, punctuation, arbitrary text
}

export type SwaraInline =
  | NoteNode
  | RestNode
  | KanNode
  | GroupNode
  | MeendNode
  | OrnamentNode
  | TextNode;

export interface BeatCell {
  swaras: SwaraInline[];
  lyric: string;                     // strictly plain text, never HTML or swara spans
  annotations?: Record<string, unknown>;
}

export interface AvartanNode {
  id: string;
  beats: BeatCell[];
}

export interface SectionNode {
  id: string;
  title: string;
  avartans: AvartanNode[];
  meta?: Record<string, unknown>;
}

export interface SwarlipiDocument {
  schemaVersion: 2;
  id: string;
  meta: DocumentMeta;
  script: ScriptMode;
  taal: TaalRef;
  sections: SectionNode[];
  extensions?: Record<string, unknown>; // namespaced per-plugin persistent data
}
```

**How this AST structurally eliminates existing bugs:**
- **Bug #1 (XSS & malformed files):** Zero `innerHTML`; strict runtime validator (`validateDocument`) checks every field, type, array bound, and file size cap (5 MB) before touching store or `localStorage`.
- **Bug #2 (Caret & multi-char Roman note bug):** A modified note is a **single `<span class="swara-note" data-alteration="komal" data-octave="1">`** — never nested wrapper spans! Typing `R` then `e` keeps the caret inside that single element, producing `raw: 'Re'` cleanly regardless of modifier order.
- **Bug #6 (Duplicate wrapping & flipped mark order):** Toggling `komal` flips `alteration` between `'komal'` and `'shuddha'`. CSS positions marks via fixed attribute selectors (`[data-alteration="tivra"][data-octave="1"]`), so vertical stacking is 100% deterministic regardless of click order.
- **Bug #5 & #8 (Lyric cell pollution & paste injection):** `BeatCell.lyric` is `string`; swara commands check `cell.field === 'swaras' && cell.el.isConnected` and verify both `range.startContainer` and `range.endContainer` inside `el`; `paste` handler strictly reads `text/plain` (or validated internal `application/x-swarlipi-fragment`).
- **Bug #3 & #7 (Undo/Redo):** Immutable `SwarlipiDocument` history stack covers metadata, section titles, taal changes, structural edits, and committed cell edits. `Ctrl+Shift+Z` / `Cmd+Shift+Z` and `Ctrl+Y` trigger Redo. `Ctrl+Z` while actively editing inside a cell commits/uses per-edit checkpoints cleanly without discarding uncommitted text (or lets native browser undo operate while composing/dirty inside the cell, with explicit history checkpointing on pause/blur).

#### Backward-Compatible v1 `.swarlipi` HTML-to-AST Migration Importer
1. **Format detection:** If `parsed.schemaVersion === 2` → run `validateV2Document`. Else if legacy v1 shape (`Array.isArray(parsed.sections)` without `schemaVersion`) → run `migrateV1ToV2(parsed)`. Also support reading legacy `localStorage` key `'swarlipi_studio_v3_autosave'` on first boot into new key `'swarlipi_studio_v4_doc'` (never overwriting the v3 backup until user edits or explicitly saves).
2. **Inert DOM-safe HTML parsing (`src/core/io/v1HtmlToAst.ts`):**
   - Use `new DOMParser().parseFromString(rawHtml, 'text/html')` (inert document — scripts never execute, image/event handlers never fire).
   - Walk `doc.body.childNodes` recursively with strict allowlist:
     - **Drop entire subtree:** `SCRIPT`, `STYLE`, `IFRAME`, `OBJECT`, `EMBED`, `SVG`, `MATH`, `LINK`, `META`, `TEMPLATE`, `IMG`, `VIDEO`, `AUDIO`, `FORM`, `INPUT`, `BUTTON`.
     - **Allowed semantic tag:** `SPAN` only. Unwrap layout wrappers (`DIV`, `P`, `B`, `I`, `EM`, `STRONG`, `FONT`) keeping only safe child nodes; convert `BR` to space `TextNode`.
     - **Allowed `SPAN` classes:** `komal`, `tivra`, `taar`, `dot-above`, `mandra`, `dot-below`, `swara-group`, `swara-meend`, `swara-kan`. Ignore all other classes and **all other attributes** (`style`, `onclick`, `onerror`, `href`, `src`, etc.).
     - **Normalize nested v1 modifier spans:** Collapse e.g. `<span class="tivra"><span class="dot-above">म</span></span>` into a single canonical `{ kind: 'note', pitch: 'M', raw: 'म', alteration: 'tivra', octave: 1 }`!
     - **Sanitize lyric cells:** Strip tags to plain `textContent` via the same inert `DOMParser` (dropping script/style subtrees completely!).
3. **Validation error reporting:** Return discriminated result `{ ok: true, doc, warnings: string[] } | { ok: false, error: string }` so malformed files never corrupt active state or `localStorage`.

---

### 4.3 Extensible Plugin / Registry Architecture

All core capabilities and future undecided features implement `SwarlipiPlugin` and register against typed registries inside `PluginContext`:

```ts
// src/core/plugins/types.ts
export interface SwarlipiPlugin {
  readonly id: string;
  readonly version: string;
  readonly description?: string;
  activate(ctx: PluginContext): void | (() => void);
}

export interface PluginContext {
  readonly store: DocumentStore;       // immutable getState(), dispatch(), subscribe()
  readonly selection: SelectionService;
  readonly events: EventBus;           // typed pub/sub: doc:changed, cell:focus, taal:changed, playback:tick...
  readonly commands: CommandRegistry;  // actions, shortcuts, when-guards (powers UI + future Cmd+K)
  readonly symbols: SymbolRegistry;    // modifiers, wraps (group/meend), inline tokens (kan/rest/ornaments)
  readonly taals: TaalRegistry;        // built-in + custom taals (id, beats, vibhags, symbols, theka)
  readonly exporters: ExporterRegistry;// print-pdf, client-pdf, swarlipi-v2, future svg/png/musicxml/midi
  readonly importers: ImporterRegistry;// swarlipi-v2, swarlipi-v1, future musicxml/text
  readonly audio: AudioRegistry;       // drones & instruments (tanpura, future tabla/playback/swarmandal)
  readonly storage: StorageRegistry;   // LocalStorageAdapter, future IndexedDB/FileSystem/CloudSync
  readonly ui: UIExtensionRegistry;    // toolbar slots, keypad rows, sidebar panels, modals, themes
  readonly migrations: MigrationRegistry; // ordered v1->v2->v3... document schema migrations
  toast(message: string, kind?: 'info' | 'success' | 'warning' | 'error'): void;
}
```

**How future undecided features drop in cleanly (zero core rewrites):**
- **Audio playback / MIDI:** Plugin reads `SwarlipiDocument` AST (`pitch`, `alteration`, `octave`, `taal.beats`), registers `play`/`stop` commands, an `AudioInstrument`, a transport toolbar slot, and an `exporters.register({ id: 'midi', ... })`.
- **Tala / Theka generator:** Reads `taals.get(id).theka`, registers command + optional panel in `ui.panels`.
- **MusicXML / SVG / PNG / Plain-text export:** Isolated module calling `exporters.register(...)` consuming AST.
- **Custom Taals manager:** Calls `taals.registerCustom(def)` + embeds `custom` snapshot inside `doc.taal.custom` for portability.
- **Transposition & Script conversion:** Pure AST transform functions registered as `commands` (`note.transpose`, `doc.convertScript`).
- **Themes (Dark / High-Contrast Print / Classical):** Registers CSS custom property bundles via `ui.themes.register(...)`.
- **Collaborative Sync / Multi-Document Library:** Implements `StorageAdapter` (e.g., IndexedDB or CRDT/WebSocket adapter) and plugs into `storage`.
- **New Ornaments (*Murki*, *Khatka*, *Gamak*, *Andolan*, *Tihai*):** Registers in `symbols` with icon, `canApplyTo`, `renderNode()`, and optional CSS class.

---

### 4.4 Vanilla CSS Design System, PDF Export, PWA & Accessibility

#### Vanilla CSS Design System (`src/styles/`)
- `tokens.css`: Semantic custom properties (`--bg-canvas`, `--bg-sheet`, `--bg-surface`, `--ink-primary`, `--ink-muted`, `--accent-maroon`, `--accent-saffron`, `--border-subtle`, `--font-ui`, `--font-deva`, spacing, radii, shadows, z-index layers). Themes override tokens via `[data-theme="..."]`.
- `base.css`: Reset, typography, focus-visible rings (accessible keyboard focus), `prefers-reduced-motion`, touch target sizing (`min-height: 44px` on mobile controls).
- `layout.css`: App shell, sticky header, responsive sheet, keypad dock (`env(safe-area-inset-bottom)`), modals, toast notifications, responsive breakpoints.
- `notation.css`: 4-row Avartan grid, Vibhag borders, deterministic Bhatkhande attribute selectors:
  - `.swara-note[data-alteration="komal"]` (underline)
  - `.swara-note[data-alteration="tivra"]::before` (vertical bar `।`)
  - `.swara-note[data-octave="1"]::before` (Taar dot `•`)
  - `.swara-note[data-octave="-1"]::after` (Mandra dot `•`)
  - `.swara-note[data-alteration="tivra"][data-octave="1"]::before` & `::after` / layered offsets (fixed order, zero flip bug!)
  - Support `data-octave="2"` / `data-octave="-2"` (double dots for *ati-taar* / *ati-mandra* ready from day one!)
  - `.swara-group`, `.swara-meend`, `.swara-kan`, `.swara-rest`.
- `print.css`: `@page { size: A4 landscape; margin: 10mm; }`, hide chrome (`.no-print`), remove scroll/min-width clipping, `break-inside: avoid` on `.avartan-wrapper` and `.pdf-protect`, `break-after: avoid` on `.section-header`, crisp black/maroon print ink.

#### Reliable Dual PDF Export
1. **Vector Print / Save as PDF (`window.print()` via `print.css`):** Primary ultra-crisp, selectable-text, infinite-DPI, offline, instant PDF path — zero canvas memory limits, perfect Devanagari shaping.
2. **Direct One-Click `.pdf` Download (Lazy-loaded `html2canvas-pro` + `jspdf`):**
   - Dynamic `import()` so initial page load stays tiny.
   - Await `document.fonts.ready` before rasterizing.
   - Render into an **off-screen fixed-width print stage** (e.g., `1050px`, no `overflow-x: auto`, no `min-w-[660px]`) so mobile exports never clip horizontally.
   - Exact scale math: `const scale = canvas.width / containerWidth` (remove `Math.ceil`).
   - Guard empty `ranges`, handle tall rows gracefully.
   - Fill slice canvas with `#ffffff` before `drawImage` to eliminate dark/transparent JPEG artifacts; emit `Page i of N` footer + app branding.
   - Robust filename sanitizer (`sanitizeFilename(title, fallback)`): strip `[\/\\:*?"<>|\x00-\x1f]`, collapse whitespace, trim trailing dots/spaces, fall back to `'swarlipi_composition'`.
   - Defer `URL.revokeObjectURL` by `1000ms` on `.swarlipi` file downloads.

#### Real Offline-Capable PWA
- `public/manifest.webmanifest` (real file, relative `start_url: "./"`, `scope: "./"`, `display: "standalone"`, `theme_color: "#7a1f2d"`, `background_color: "#faf6f0"`, local SVG + PNG icons `192×192`, `512×512`, and `maskable` icon + `apple-touch-icon.png`).
- Minimal, zero-peer-dep **Service Worker** (`public/sw.js` + tiny ~25-line Vite `closeBundle` plugin writing a versioned precache list of all `dist/` assets including self-hosted WOFF2 fonts) — avoids `vite-plugin-pwa` peer-dep lag against `vite@8.x`. Cache-first for hashed assets, network-first/stale-while-revalidate for `index.html`, with a non-intrusive `"Update available — Reload"` toast.

#### Accessibility & Polish
- `<html lang="en">` with `lang="hi"` applied specifically to Devanagari notation/lyric cells and section inputs.
- Modals: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, focus trap + focus restore on close, Escape-key dismiss, backdrop click-to-close.
- Metadata `<label for="...">` linked properly to every input/select; icon-only buttons have clear `aria-label`.
- Cells: `role="textbox"`, `aria-multiline="false"`, dynamic `aria-label` (e.g., `"Sthayi, line 1, beat 4, swara"` / `"lyric"`).
- Delete-line button visible on `:focus-within` and touch devices (`@media (hover: none)`), not just `:hover`.
- Clear previous `setTimeout` IDs in `showToast` and `saveAutoSave` badge updates.
- Tanpura audio engine: generation token (`stopGeneration++`) preventing stale `320ms` timer from killing newly started oscillators, disconnect `tanpuraGain`, and add missing **`B` (`246.94 Hz`)** option!
- Accurate shortcuts modal reflecting actual navigation (`Tab`/`Shift+Tab`, arrow keys, `Ctrl+Z`, `Ctrl+Shift+Z`/`Ctrl+Y`).

---

### 4.5 Proposed Code Layout

```text
Swarlipi-Studio/
├── index.html                        # Clean Vite shell (no CDNs, no inline JS/handlers)
├── package.json
├── tsconfig.json
├── vite.config.ts                    # base: './', sw precache manifest plugin, chunking
├── vitest.config.ts                  # jsdom env, coverage config
├── playwright.config.ts              # reuses system Chrome / /opt/ms-playwright
├── eslint.config.js
├── .github/workflows/deploy.yml      # Build, test, deploy dist/ to GitHub Pages
├── public/
│   ├── manifest.webmanifest
│   ├── sw.js                         # Versioned offline service worker
│   └── icons/                        # icon.svg, icon-192.png, icon-512.png, apple-touch-icon.png
├── src/
│   ├── main.ts                       # Bootstraps core, registers built-in plugins, mounts UI
│   ├── styles/
│   │   ├── tokens.css                # Palette, typography, spacing, theme tokens
│   │   ├── base.css                  # Reset, fonts, focus-visible, motion prefs
│   │   ├── layout.css                # Header, workspace, dock, modals, toasts
│   │   ├── notation.css              # 4-row grid, deterministic Bhatkhande marks
│   │   └── print.css                 # @media print A4 landscape vector PDF
│   ├── core/
│   │   ├── model/
│   │   │   ├── types.ts              # v2 SwarlipiDocument & Swara AST types
│   │   │   ├── factory.ts            # createBlankDocument, createEmptyAvartan, ids
│   │   │   ├── validate.ts           # Strict runtime schema validator (no external dep)
│   │   │   └── ast.ts                # Pure AST helpers (toggleModifier, wrap, canonicalize, plainText)
│   │   ├── io/
│   │   │   ├── v1HtmlToAst.ts        # Inert DOMParser allowlist HTML->AST sanitizer
│   │   │   ├── migrations.ts         # SchemaMigrationRegistry (v1 -> v2 -> ...)
│   │   │   ├── serializer.ts         # JSON serialize/deserialize + file size checks
│   │   │   └── filename.ts           # Safe cross-OS filename sanitizer
│   │   ├── state/
│   │   │   ├── store.ts              # Immutable DocumentStore + Undo/Redo history stack
│   │   │   └── events.ts             # Typed EventBus
│   │   ├── registries/
│   │   │   ├── symbolRegistry.ts
│   │   │   ├── taalRegistry.ts       # Built-in TAALS + custom taal API
│   │   │   ├── commandRegistry.ts
│   │   │   ├── exporterRegistry.ts
│   │   │   ├── importerRegistry.ts
│   │   │   ├── audioRegistry.ts
│   │   │   ├── storageRegistry.ts
│   │   │   └── uiRegistry.ts
│   │   └── plugins/
│   │       ├── types.ts              # SwarlipiPlugin, PluginContext
│   │       └── pluginManager.ts      # Register, activate, dispose
│   ├── editor/
│   │   ├── astRenderer.ts            # One-way AST -> safe DOM (zero innerHTML)
│   │   ├── domToAst.ts               # Live cell childNodes -> sanitized AST parser
│   │   ├── selection.ts              # Safe cell/range tracking & restoration
│   │   ├── cellController.ts         # beforeinput, IME composition, paste, keyboard nav
│   │   └── gridView.ts               # 4-row Avartan grid renderer
│   ├── ui/
│   │   ├── dom.ts                    # Safe el() / svg() helpers (never innerHTML)
│   │   ├── icons.ts                  # Inline SVG icon library
│   │   ├── header.ts                 # Top bar wired via CommandRegistry
│   │   ├── keypad.ts                 # Virtual Swara keypad, modifiers, Kan picker
│   │   ├── modal.ts                  # Accessible dialog manager (focus trap, Esc, backdrop)
│   │   ├── toast.ts                  # Timer-safe toast manager
│   │   └── shortcuts.ts              # Keybinding dispatcher bound to CommandRegistry
│   ├── plugins/
│   │   ├── builtin-notation/         # Komal, Tivra, Taar, Mandra, Group, Meend, Kan, Rests
│   │   ├── builtin-taals/            # Teentaal, Ektaal, Jhaptaal, Rupak, Dadra, Keherwa, Deepchandi, Bhajani
│   │   ├── builtin-storage/          # LocalStorageAdapter (v4 key + v3 fallback migration, timer-safe badge)
│   │   ├── builtin-tanpura/          # Bug-free Web Audio drone (generation token, B note, clean disconnect)
│   │   ├── builtin-pdf/              # Native vector print + lazy html2canvas-pro/jspdf client PDF
│   │   └── builtin-file-io/          # Save/Open .swarlipi (v1+v2), deferred objectURL revoke
│   └── future-plugins-here/          # (Example doc only: playback, midi, musicxml, themes, sync)
└── tests/
    ├── unit/                         # Vitest: ast, validate, v1HtmlToAst (XSS fuzz), migrations,
    │                                 #         filename, pdfPagination, store/undo-redo, taalResize
    ├── dom/                          # Vitest + jsdom: astRenderer, modifiers (all 16 combos + 24 orders),
    │                                 #                 Roman typing, Kan/Group/Meend lyric guard, paste, modals
    └── e2e/                          # Playwright: full editor workflows, IME sim, mobile viewport,
                                      #             tanpura race test, PDF export check, offline SW check
```

---

### 4.6 Milestone Decomposition (5 Module-Boundary Milestones)

| # | Milestone | Scope & Key Deliverables | Exit Interface Contract / Verification |
|---|---|---|---|
| **M1** | **Tooling, Design System & PWA Shell** | Scaffold Vite + TypeScript + ESLint + Prettier + Vitest + Playwright configs; self-host `@fontsource/inter` & `@fontsource/noto-sans-devanagari`; extract Vanilla CSS design system (`tokens`, `base`, `layout`, `notation`, `print`); create real `public/manifest.webmanifest`, local SVG/PNG icons, `public/sw.js` + Vite precache list; add `.github/workflows/deploy.yml`. | `npm run build`, `npm run typecheck`, `npm run lint` pass with zero CDN links in built `dist/index.html`; offline SW manifest lists all built assets including WOFF2 fonts. |
| **M2** | **Core AST, Safe v1 Migration & Plugin Kernel** | Implement `src/core/model/*`, `src/core/io/*` (inert `DOMParser` v1 HTML→AST sanitizer + strict validator + filename sanitizer), `src/core/state/*` (immutable store + Undo/Redo covering meta/titles/cells + `EventBus`), `src/core/registries/*`, `src/core/plugins/*`. | 100% pure TS with zero UI imports. Vitest suite verifies: XSS payloads neutralized (`<script>`, `<img onerror>`, `javascript:`, `style=`), malformed `.swarlipi` files rejected cleanly, all v1 modifier nestings normalize to canonical AST, schema migrations v1→v2 lossless, Undo/Redo covers all mutations. |
| **M3** | **AST-Backed Notation Editor & Accessible UI** | Build `src/editor/*` (`astRenderer`, `domToAst`, `selection`, `cellController`, `gridView`) and `src/ui/*` (`dom`, `icons`, `header`, `keypad`, `modal`, `toast`, `shortcuts`). Wire `builtin-notation`, `builtin-taals`, `builtin-storage` (with `v3→v4` auto-save migration). Eliminate **all** `innerHTML` & inline event handlers. | Zero `innerHTML` in `src/`. Vitest+jsdom verifies: all 16 modifier subsets & 24 permutations, multi-char Roman typing (`R`→`Re`) across both modifier orders, deterministic mark stacking, modifier toggle-off, Kan/Group/Meend rejected on lyric cells, plain-text paste sanitization, `Ctrl+Shift+Z` Redo & in-cell Undo safety, taal truncation warning, modal ARIA/focus/Esc/backdrop, timer-safe toast/badge. |
| **M4** | **Built-in Audio, File I/O & Dual PDF Export** | Implement `builtin-tanpura` (generation-token stop race fix, `tanpuraGain.disconnect()`, missing `B` 246.94 Hz), `builtin-file-io` (v1/v2 open, v2 save, safe filenames, deferred `revokeObjectURL`), `builtin-pdf` (native `@media print` vector PDF + lazy-loaded off-screen `1050px` `html2canvas-pro` + `jspdf` with exact `canvas.width / containerWidth`, white fill, `document.fonts.ready`). | `pdf-pagination` unit tests pass directly against exported TS module (no `vm` slicing!). Initial bundle excludes `jspdf`/`html2canvas-pro` (verified as separate async chunk in `vite build` output). Tanpura rapid OFF/ON test leaves zero leaked oscillators. |
| **M5** | **Playwright E2E, Music-Expert QA & Production Sign-off** | Migrate legacy `tests/modifiers.test.html` coverage into Vitest + Playwright E2E; run full desktop & mobile viewport tests (including offline reload, PDF export non-clipping, accessibility checks, visual screenshot review with Devanagari glyphs rendered via self-hosted fonts); incorporate Music Expert subagent feedback (Rupak notation, Sam/Khali symbols, musician ergonomics); update `README.md` with build/deploy instructions. | `npm run build && npm run typecheck && npm run lint && npm test && npm run test:e2e` all pass; music-expert user walkthrough signs off on usability & Bhatkhande correctness. |

---

## 5. Verification Method

To independently verify the observations in this report:
1. **Environment & tools:**
   ```bash
   node -v && npm -v && pnpm -v && google-chrome --version
   echo "$PLAYWRIGHT_BROWSERS_PATH" && ls -la /opt/ms-playwright
   fc-list :lang=hi
   ```
2. **Existing repo & baseline test:**
   ```bash
   cd /home/antigravity/Adityatandp/Swarlipi-Studio
   git log -n 8 --oneline
   node --test tests/pdf-pagination.test.js
   ```
3. **External CDNs & key bug sites in `index.html`:**
   Inspect lines `2`, `14`, `17`, `20`, `23-25`, `57-374`, `410-422`, `608-621`, `1182-1204`, `1296-1330`, `1356`, `1421`, `1474-1545`.
4. **Invalidation conditions:**
   - If `npm install` during M1 reveals a peer-dependency conflict with `typescript@7.1.2` against `vite@8.4.6`, `vitest@5.1.2`, or `eslint@10.17.0`, pin `typescript@^5.9` (and matching `@typescript-eslint` version).
   - If Music Expert review mandates different Rupak/Khali/modifier conventions, update `builtin-taals` / `builtin-notation` definitions — the core architecture and AST remain unchanged.

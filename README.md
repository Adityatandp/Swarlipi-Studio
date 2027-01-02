# Swarlipi Studio

An offline-capable, production web studio for writing, formatting, practicing, and exporting **Hindustani Classical (Bhatkhande) musical notations** in Devanagari and Roman scripts.

**Live site:** [Swarlipi Studio](https://adityatandp.github.io/Swarlipi-Studio/)

---

## Key Features

- **Canonical Bhatkhande Notation Engine (v2 AST):** Structured, XSS-free document model storing each beat as typed notation tokens (`note`, `rest`, `kan`, `group`, `meend`, `ornament`, `text`) with plain-text lyrics and single canonical `alteration` / `octave` slots per note.
- **Click-Order-Invariant Modifier Stacking:** Tivra hairline tick (inner) → Taar / Ati-Taar dot (outer) → Ornament → Meend arc above; Komal horizontal bar (inner) → Mandra / Ati-Mandra dot (outer) → Matra Group crescent (*Ardhachandra*) below.
- **14 Built-in Taals with Optional Theka Row:** Teentaal, Ektaal, Jhaptaal, Rupak, Dadra, Keherwa, Dhamar, Chautaal, Ada Chautaal, Deepchandi, Tilwada, Sultaal, Bhajani, and Jhoomra — plus optional 8+8 split view for narrow/mobile layouts.
- **Live Script Transliteration:** Segmented pill toggles non-destructively between **Devanagari** (`अ`: `सा रे ग म प ध नि`), **Roman Full** (`Sa`: `Sa Re Ga Ma Pa Dha Ni`), and **Roman Compact** (`S`: `S R G M P D N`).
- **Ornaments & Composition Sections:** Pre/Post modifier-aware Kan grace notes, Matra Groups, cross-beat SVG Meend glide arcs, Khatka `( )`, Andolan `~`, Gamak `≈`, Avagraha `ऽ`, Sustain `-`, plus **Swar Vistar** (pinned freeform), **Palta** (freeform), and **Aalap with Taal** (metered) section presets.
- **Built-in Tanpura Drone:** Web Audio API shruti drone across all 12 chromatic keys (`C`–`B`, including `B` = `246.94 Hz`) with traditional just-intonation tunings (`Sa–Pa`, `Sa–Ma`, `Sa–Ni`), volume slider, `Alt+T` toggle, and persisted preferences.
- **Dual Print & PDF Export:** Crisp vector browser print (`@media print`) plus direct `.pdf` download (A4 Portrait `794px` stage default, configurable via the **PDF & Page Setup** modal for Portrait/Landscape, A4/Letter/Legal, Split 8+8, and PNG/JPEG) via lazy-loaded `html2canvas-pro` and `jspdf` with `document.fonts.ready`, white background fill, row break protection, and `Page i of N` footers.
- **Safe `.swarlipi` File I/O & Offline PWA:** Validated v2 JSON save/open with inert `DOMParser` allowlist migration for legacy v1 `.swarlipi` files (and `localStorage` `v3 → v4` migration), self-hosted **Inter** & **Noto Sans Devanagari** fonts, local app icons, and a precached Service Worker.
- **Full Accessibility & Undo Safety:** ARIA-labeled controls, dialogs with focus traps and `Escape` close, touch-friendly line actions, Taal-switch truncation confirmation modal, and undo history covering cells, metadata, section titles, and taal changes.

---

## Bhatkhande Notation Conventions

| Convention | Standard Used | Notes |
| --- | --- | --- |
| **Sam** | **`×`** (`U+00D7`) | Typographic multiplication sign across grid, taal metadata, and PDF |
| **Khali** | **ASCII `0`** | Consistent across all taals, UI labels, PDF export, and documentation |
| **Rupak (7 Matras)** | **`×/0 \| 2 \| 3`** | Bhatkhande *Kramik Pustak Malika* standard (simultaneous Sam & Khali wave on matra 1, claps on matras 4 and 6). Tooltips/legend note the NCERT `0 / 1 / 2` equivalence. |
| **Vikrit Hints** | Non-blocking toast | Gentle reminder when applying Komal to `Sa`/`Pa`/`Ma` or Tivra to non-`Ma` |

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Tab` / `Shift+Tab` | Move beat-to-beat within the active row (Swara or Lyric), skipping action buttons |
| `ArrowLeft` / `ArrowRight` | Move to previous / next beat when the caret is at a cell boundary |
| `ArrowUp` / `ArrowDown` | Switch between the Swara and Lyric row of the same beat |
| `Enter` | Prevented in single-line cells to preserve grid alignment |
| `Ctrl/Cmd + Z` | Undo last keystroke inside a dirty cell; otherwise Undo composition history |
| `Ctrl/Cmd + Shift + Z` / `Ctrl/Cmd + Y` | Redo composition change |
| `Alt + T` | Toggle Tanpura drone |
| `Ctrl/Cmd + S` | Save `.swarlipi` project file |
| `Ctrl/Cmd + O` | Open `.swarlipi` project file |
| `Ctrl/Cmd + P` | Print notation (vector A4 portrait default, configurable via Page Setup) |
| `Esc` | Close active modal dialog |

---

## Tanpura Drone Guide

1. Choose your **Sa** pitch from `C (Safed 1)` through `B (Safed 7)` (`130.81 Hz` – `246.94 Hz`).
2. Select a traditional 4-string just-intonation tuning:
   - **`Sa–Pa`** (`[0.75, 1, 1, 0.5]`) — standard Pancham drone
   - **`Sa–Ma`** (`[2/3, 1, 1, 0.5]`) — for Pa-varjya ragas (e.g., Malkauns, Bageshri)
   - **`Sa–Ni`** (`[15/16, 1, 1, 0.5]`) — for Ni-prominent ragas (e.g., Marwa, Puriya, Sohni)
3. Adjust the **Tanpura volume** slider and click **Tanpura** (or press `Alt+T`). Key, tuning, and volume are saved automatically in `localStorage`.

---

## Print & PDF Export Guide

- **Print (`Ctrl/Cmd + P`):** Uses native browser vector rendering via `src/styles/print.css` — sharp typography at any zoom, hidden chrome/placeholders/selection highlights, wrapped metadata values, and `break-inside: avoid` on every avartan and legend block.
- **Export PDF:** Opens the **PDF & Page Setup** modal (Portrait/Landscape, A4/Letter/Legal, Split 8+8, PNG/JPEG, visibility toggles), lazily loads `html2canvas-pro` and `jspdf` on demand, awaits `document.fonts.ready`, renders a cloned fixed-width stage (`794px` for A4 Portrait) with white backing before encoding, recalculates cross-beat Meend SVG overlays, preserves section header + first row grouping, and stamps `Swarlipi Studio` / `Page i of N` footers. Toggle **Legend** in the metadata strip to include a Bhatkhande symbol key.

---

## Architecture Overview (v2)

```text
src/
├── main.ts                 # App bootstrap, font/CSS imports, built-in plugin registration, SW updater
├── styles/                 # Vanilla CSS design system (tokens, base, layout, notation, print)
├── core/
│   ├── model/              # v2 types, factory, AST helpers, transliterator, music rules, validator
│   ├── io/                 # Inert DOMParser v1→v2 migrator, serializer, filename sanitizer, PDF pagination
│   ├── state/              # EventBus and immutable DocumentStore with coalesced Undo/Redo history
│   ├── registries/         # Map-backed Symbol, Taal, Command, Exporter, Importer, Audio, Storage, UI registries
│   └── plugins/            # SwarlipiPlugin contract & PluginManager
├── editor/                 # Zero-innerHTML AST renderer, DOM→AST parser, caret/IME cell controller, grid & Meend SVG
├── ui/                     # Safe DOM/SVG helpers, header, metadata bar, keypad dock, modals, toasts, shortcuts
└── plugins/
    ├── builtin-taals/      # 14 canonical Hindustani taals & Rupak note
    ├── builtin-notation/   # 14 notation symbols & 15 keypad commands
    ├── builtin-storage/    # Debounced LocalStorageAdapter (v4 + non-destructive v3 migration)
    ├── builtin-tanpura/    # Race-free Web Audio API Tanpura drone
    ├── builtin-file-io/    # Validated .swarlipi save/open with deferred URL revoke & replace confirmation
    └── builtin-pdf/        # Vector print + lazy html2canvas-pro/jsPDF exporter
```

---

## Development, Testing & Deployment

Requires **Node.js `>=20.19.0`**.

```bash
npm install
npm run dev         # Start local Vite dev server
npm run typecheck   # Strict TypeScript check (tsc --noEmit)
npm run lint        # ESLint across src/ and tests/
npm run format      # Prettier check
npm test            # Vitest unit & jsdom behavioral suite
npm run test:e2e    # Playwright end-to-end test suite
npm run build       # Typecheck + production build into dist/ with SW precache manifest
```

### Deploy with GitHub Pages

Production deployments are automated via `.github/workflows/deploy.yml`:

1. In your GitHub repository, open **Settings → Pages** and select **Source: GitHub Actions**.
2. Push to `main`. The workflow installs dependencies, builds `dist/` (with `base: './'`, bundled self-hosted fonts, and generated Service Worker precache asset list), and deploys directly to GitHub Pages.

---

## Plugin Extension Guide

Future features (synthesizer playback, MIDI/MusicXML export, custom taal builders, raga reference tools, alternate notation renderers, or cloud sync) plug in through `SwarlipiPlugin` without modifying core:

```ts
import type { PluginContext, SwarlipiPlugin } from './core';

export const myFeaturePlugin: SwarlipiPlugin = {
  id: 'my-feature',
  version: '1.0.0',
  description: 'Adds a custom taal and toolbar action',
  activate(ctx: PluginContext) {
    const unregTaal = ctx.taals.register({
      id: 'addha',
      name: 'Addha (अद्धा)',
      beats: 16,
      divisions: [4, 4, 4, 4],
      vibhags: [0, 4, 8, 12],
      symbols: { 0: '×', 4: '2', 8: '0', 12: '3' },
    });

    const unregCmd = ctx.commands.register({
      id: 'my-feature.run',
      label: 'Run My Feature',
      keybinding: 'Alt+M',
      execute: () => ctx.toast('Hello from plugin!', 'success'),
    });

    const unregBtn = ctx.ui.toolbar.register({
      id: 'my-feature-btn',
      group: 'right',
      order: 50,
      render(container) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-header';
        btn.textContent = 'My Tool';
        btn.addEventListener('click', () => ctx.commands.execute('my-feature.run'));
        container.appendChild(btn);
        return () => btn.remove();
      },
    });

    return () => {
      unregBtn();
      unregCmd();
      unregTaal();
    };
  },
};
```

Register it with `app.registerPlugin(myFeaturePlugin)` (or pass `extraPlugins: [myFeaturePlugin]` to `createStudioApp()`). All registries (`commands`, `symbols`, `taals`, `exporters`, `importers`, `audio`, `storage`, `ui`, `migrations`) return disposer callbacks automatically invoked on teardown.

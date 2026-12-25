# Worker M1 Handoff — Tooling, Design System & PWA Shell

**Type:** Hard Handoff (Milestone M1 Complete)
**Agent:** `worker_m1`
**Timestamp:** 2026-12-25T13:24:45Z
**Repository:** `/home/antigravity/Adityatandp/Swarlipi-Studio`

---

## 1. Observation

### 1.1 Environment & Peer-Dependency Findings
- Node `v22.23.5`, npm `12.2.2`, Python Pillow `13.0.0`, `/opt/ms-playwright/chromium-1255/chrome-linux64/chrome`, and `/usr/bin/google-chrome` are present.
- `npm view typescript-eslint version peerDependencies --json` returned:
  ```json
  { "version": "8.77.0", "peerDependencies": { "eslint": "^8.57.0 || ^9.0.0 || ^10.0.0", "typescript": ">=4.8.4 <6.1.0" } }
  ```
- `npm install --no-audit --no-fund` with `typescript: "~5.9.3"` and `@types/node: "^22.15.0"` succeeded cleanly in 25s (`added 187 packages`, 0 peer conflicts).
- Verified font subsets exist inside `node_modules/@fontsource/inter/latin-{4,5,6,7}00.css` and `node_modules/@fontsource/noto-sans-devanagari/devanagari-{4,5,6,7}00.css` (with `.woff2` files under `files/`).

### 1.2 Verification Outputs (Final Run After All Edits)
- `npm run typecheck` (`tsc --noEmit`): exited `0`, zero errors.
- `npm run lint` (`eslint src tests`): exited `0`, zero errors/warnings.
- Synthetic ESLint XSS-sink self-test (`npx eslint --stdin --stdin-filename src/__ban_check.ts`): caught **5/5** banned sinks (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`).
- `npm test` (`vitest run`): `Test Files 1 passed (1)`, `Tests 5 passed (5)`.
- `npm run build` (`tsc --noEmit && vite build`): exited `0`, built in `222ms`:
  - `dist/index.html` (`1.22 kB`)
  - `dist/assets/index-CxI__ldy.css` (`35.97 kB`, gzip `7.20 kB`)
  - `dist/assets/index-D9rcKs33.js` (`2.13 kB`, gzip `0.88 kB`)
  - All 8 `.woff2` font files (Inter latin 400–700 + Noto Sans Devanagari 400–700) plus `.woff` fallbacks emitted cleanly under `dist/assets/`.
- `npm run format`: `All matched files use Prettier code style!`
- `node --check dist/sw.js`: exited `0`.
- `dist/sw.js` verified head:
  - `const CACHE_VERSION = 'swarlipi-58bb76e88ba5';`
  - `const PRECACHE_ASSETS = ["./", "./assets/index-CxI__ldy.css", "./assets/index-D9rcKs33.js", <8 WOFF2 fonts>, <5 icons>, "./index.html", "./manifest.webmanifest"];`
- `grep -nE 'https?://' dist/index.html`: `ZERO external URLs in dist/index.html`.
- PNG icon verification via Python Pillow & visual `view_file` inspection:
  - `public/icons/icon-192.png`: `PNG (192, 192) RGBA` (22,341 bytes)
  - `public/icons/icon-512.png`: `PNG (512, 512) RGBA` (139,194 bytes)
  - `public/icons/icon-maskable-512.png`: `PNG (512, 512) RGB` (full-bleed seamless maroon gradient, emblem inside safe zone)
  - `public/icons/apple-touch-icon.png`: `PNG (180, 180) RGB` (full-bleed seamless maroon gradient)
- `git status -s`: confirmed only M1-owned files created/modified (`README.md`, `tests/pdf-pagination.test.js`, and `tests/modifiers.test.html` untouched).

### 1.3 Bugs Caught & Fixed During M1 Verification
1. `swPrecachePlugin` placeholder replacement initially hit the literal `__SW_CACHE_VERSION__` / `__SW_PRECACHE_ASSETS__` strings inside the top doc comment of `public/sw.js` instead of the JS `const` declarations. Fixed by removing literal tokens from the comment and switching `vite.config.ts` to `.replaceAll(...)` (with function replacer for JSON). Verified `dist/sw.js` syntax with `node --check dist/sw.js`.
2. Visual inspection of `icon-maskable-512.png` caught a faint inner gradient square edge from the SVG background `<rect>`. Regenerated both `icon-maskable-512.png` and `apple-touch-icon.png` with the inner SVG `<rect>` removed for a seamless full-bleed background gradient.
3. Unit test regex `/(?<!min-)height:\s*\d+/` falsely matched `line-height: 2;`. Tightened to `/(?:^|[;\s])height:\s*\d+/`.

---

## 2. Logic Chain

1. **Tooling & Peer Compatibility:** Because `typescript-eslint@8.77.0` restricts `typescript` to `<6.1.0`, pinning `typescript: "~5.9.3"` keeps `tsc`, `eslint`, `vite@8.4.6`, and `vitest@5.1.2` compatible with zero peer warnings (Observation §1.1).
2. **Design System & Notation Invariants:**
   - Warm ivory/parchment palette (`#f5eee3`, `#faf6f0`, `#fdfbf7`, `#f2eadc`), deep charcoal ink (`#231b16`), classic maroon accent (`#7a1f2d`), subtle saffron (`#b45309`), sage saved badge (`#1f6f50`), hairline rules (`#ded2c2`).
   - `.cell-swara` uses `display: block` (with `white-space: pre-wrap`) rather than `display: flex`, fixing A1 space collapse.
   - `.cell-swara` (`min-height: 4.35rem`) and `.cell-lyric` (`min-height: 2.3rem`) use dynamic `min-height` with generous top/bottom padding (`padding: 1.35em 4px 1.05em`), fixing A18 clipping for stacked marks and dense 4–8 note beats.
   - Canonical flat `.swara-note` attribute selectors render `::before` (above: Tivra tick, Taar/Ati-Taar dot(s), or layered Tivra-inner + Taar/Ati-Taar-outer via `linear-gradient` + `radial-gradient`) and `::after` (below: Komal bar, Mandra/Ati-Mandra dot(s), or layered Komal-inner + Mandra/Ati-Mandra-outer) — 100% click-order invariant and print-safe via `print-color-adjust: exact`.
   - `.line-actions` sits **outside** `.avartan-scroll` so `overflow-x: auto` never clips row buttons (fixes A6), and stays visible on `:focus-within` and touch devices (`@media (hover: none), (pointer: coarse)`).
   - `.toast-container` sits below the header on desktop and above the bottom keypad dock on mobile (`@media (max-width: 768px)`), fixing A16 mobile overlap.
   - `print.css` provides full `@media print` A4 landscape parity plus `.pdf-export-stage` (`1050px` off-screen stage for M4).
3. **Offline PWA:** Bundling `@fontsource/inter` and `@fontsource/noto-sans-devanagari` locally + injecting all built JS/CSS/WOFF2/icon/manifest paths into `dist/sw.js` (and emitting `dist/sw-precache.json`) guarantees zero external network calls and complete offline rendering even on Linux systems without `Noto Sans Devanagari`. Legacy `.woff` files are excluded from the SW precache list to avoid duplicating ~400 KB in cache while staying in `dist/assets/`.

---

## 3. Caveats

- **Note for M2/M3/M4 — TypeScript & `@types/node` pins:** `typescript` is pinned to `~5.9.3` (do not bump to TS 7 until `typescript-eslint` adds peer support). `@types/node` is pinned to `^22.15.0` to match Node 22.
- **Note for M3 (`src/styles/layout.css` & `notation.css` class contract):**
  - Shell & header: `.app-shell`, `.studio-header`, `.studio-header-inner`, `.brand`, `.status-badge[data-state="saved|saving|error"]`, `.segmented-control`, `.tanpura-control[data-playing="true"]`, `.sheet-workspace`, `.sheet-paper`, `.metadata-panel`, `.meta-details-toggle`, `.meta-details`, `.meta-control-interactive`, `.meta-value-print` (`.print-only`), `.sections-container`, `.section-block`, `.section-header`, `.line-row`, `.line-row-content`, `.line-actions`, `.keypad-dock`, `.keypad-btn[aria-pressed="true"]`, `.modal-backdrop`, `.modal-dialog`, `.toast-container`, `.toast[data-kind="info|success|warning|error"]`.
  - Notation grid: `.avartan-scroll`, `.avartan-wrapper`, `.avartan-grid[data-beats="..."]`, `.avartan-split`, `.meend-overlay`, `.meend-arc`, `.beat-cell`, `.vibhag-start`, `.selected`, `.cell-num`, `.cell-swara`, `.cell-lyric`, `.cell-symbol`, `.is-khali`, `.cell-theka`, `.freeform-line`.
  - Canonical note markup: `<span class="swara-note" data-alteration="komal|tivra" data-octave="-2|-1|1|2">`, `<span class="swara-kan" data-kan-pos="pre|post">`, `<span class="swara-group">`, `<span class="swara-meend">`, `<span class="swara-ornament" data-ornament="andolan|gamak|khatka|murki">`, `<span class="swara-rest">`.
- **Note for M4 (`vite.config.ts` / `print.css`):** M4's dynamic `import('html2canvas-pro')` and `import('jspdf')` chunks will automatically be picked up by `swPrecachePlugin` in `dist/sw-precache.json` and `dist/sw.js` during `npm run build`. `.pdf-export-stage` and `.pdf-export-mode` are ready in `src/styles/print.css`.
- **`npm` install-scripts notice:** `core-js@3.52.0` (transitive dep) had its optional postinstall script skipped by npm's allowlist; build/tests are unaffected.
- **Playwright E2E:** `playwright.config.ts` is configured and ready (`tests/e2e`, port `4173`), though no E2E tests exist yet (owned by E2E track).
- **Browser visual rendering of CSS notation marks:** Verified via static unit checks and visual inspection of PNG icons; live browser rendering of stacked marks (`tivra+taar`, `komal+mandra`, `meend`, `group`, `andolan`, `gamak`) will be tested once M3 mounts the real AST renderer.

---

## 4. Conclusion

Milestone M1 is **complete and verified**. All configs, strict TypeScript/ESLint/Prettier setup, self-hosted fonts, complete 5-file Vanilla CSS manuscript design system, clean `index.html`, minimal safe `src/main.ts`, genuine SVG & PNG PWA icons, `manifest.webmanifest`, versioned `sw.js` with Vite precache plugin, GitHub Pages deploy workflow, and M1 unit tests pass cleanly with zero CDN dependencies and zero `innerHTML` usage.

**Files Created/Modified:**
- Configs & CI: `package.json`, `package-lock.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `playwright.config.ts`, `eslint.config.js`, `.prettierrc`, `.gitignore`, `.github/workflows/deploy.yml`
- App & Styles: `index.html`, `src/vite-env.d.ts`, `src/main.ts`, `src/styles/tokens.css`, `src/styles/base.css`, `src/styles/layout.css`, `src/styles/notation.css`, `src/styles/print.css`
- PWA Assets: `public/manifest.webmanifest`, `public/sw.js`, `public/icons/icon.svg`, `public/icons/icon-192.png`, `public/icons/icon-512.png`, `public/icons/icon-maskable-512.png`, `public/icons/apple-touch-icon.png`
- Tests: `tests/unit/design-shell.test.ts`

---

## 5. Verification Method

Run in `/home/antigravity/Adityatandp/Swarlipi-Studio`:
```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run format
node --check dist/sw.js
grep -nE 'https?://' dist/index.html || echo "OK: no external URLs"
cat dist/sw-precache.json
```

**Invalidation conditions:**
- Any external `http://` or `https://` URL appearing in `index.html` or `dist/index.html`.
- `__SW_CACHE_VERSION__` or `__SW_PRECACHE_ASSETS__` remaining unreplaced inside `dist/sw.js` JS declarations.
- `.cell-swara` reverted to `display: flex` or fixed `height:`.
- Upgrading `typescript` to 7.x without confirming `typescript-eslint` peer compatibility.

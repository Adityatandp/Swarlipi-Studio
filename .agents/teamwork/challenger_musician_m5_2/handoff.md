# Swarlipi-Studio M5 Live Musician QA & Adversarial Challenge Report

**Type:** Hard Handoff (`challenger_musician_m5_2` — Expert Hindustani Classical Musician & Real-World User)
**Timestamp:** 2026-12-25T13:49:45Z
**Target Tested:** Built production `dist/` served locally on `http://127.0.0.1:4179/` in headless Playwright Chromium (`/opt/ms-playwright/chromium-1255/chrome-linux64/chrome`)
**Verdict:** **`REQUEST_CHANGES`** (Overall risk: **HIGH** — core musicology, AST, safety rails, PDF export, and fonts are genuinely impressive, **BUT** 5 real high-visibility bugs in CSS/print/mobile/default UI state and 5 medium/low polish defects directly harm real-world musicians on desktop, mobile, and print!)

---

## Challenge Summary

**Overall risk assessment**: **HIGH** (10 concrete live-reproduced defects: 5 High, 4 Medium, 1 Low/Polish group — ZERO console errors, ZERO page errors).

All screenshots saved under `/home/antigravity/Adityatandp/Swarlipi-Studio/.agents/teamwork/challenger_musician_m5_2/` and visually inspected with `view_file`:
- `probe-initial.png` — initial load at `1440×900`
- `desktop-yaman.png` — Script 1 (Raga Yaman in Teentaal, fullPage)
- `stacked-marks-zoom.png` — 3× DPR zoomed Antara beats 12–16 (`म॑ं` Taar→Tivra vs Tivra→Taar)
- `yaman-line2-ornaments-zoom.png` — 3× DPR zoomed Sthayi line 2 (Kan, Dugun, Chaugun, Mandra, Theka alignment)
- `rupak-bhairavi.png` — Script 2 (Raga Bhairavi in Rupak `×/0 | 2 | 3`)
- `ektaal-bhairav.png` — Script 3 (Raga Bhairav + Puriya Dhanashri in Ektaal + Mukhda + Toda)
- `print-preview.png` — `@media print` emulation of Script 3
- `mobile-390.png` — `390×844` viewport (above the fold)
- `mobile-390-full.png` — `390×844` fullPage
- `x-meend-single.png` — single-row cross-beat Meend (`ग → म → प`)
- `x-meend-split8.png` — `Split 8+8 view` with cross-beat Meend active (arc vanished!)

---

## 1. Observation

### 1.1 Confirmed Live Defects (Empirical Playwright + Screenshot + Source Evidence)

1. **[HIGH] `.kan-picker-bar` is permanently stuck visible & cannot be closed (`probe-initial.png`, `desktop-yaman.png`, `rupak-bhairavi.png`, `ektaal-bhairav.png`, `mobile-390.png`)**
   - Live probe: `kanPickerClass: "keypad-row kan-picker-bar"`, `kanPickerHiddenAttr: true`, `kanPickerDisplay: "flex"`, `kanPickerHeight: 40`.
   - After clicking `#btnCloseKan`: `{ hidden: true, display: "flex" }`.
   - Root cause: `src/styles/layout.css:708-709` declares `.keypad-row { display: flex; }`, overriding UA `[hidden] { display: none; }`, and `src/styles/base.css` contains no `[hidden] { display: none !important; }` rule.

2. **[HIGH] Print view duplicates every section title AND clips the left edge (`print-preview.png`)**
   - Visually observed in `print-preview.png`: Every section renders its heading **twice** (`स्थायी (Sthayi)` maroon bold + `स्थायी (Sthayi)` plain dark; same for `मुखड़ा (Mukhda)` and `तोड़ा (Toda)`).
   - Visually observed in `print-preview.png`: Left edge is clipped — `स्थायी` renders as `थायी`, `मुखड़ा` as `खड़ा`, `तोड़ा` as `ड़ा`, and the left border of the avartan grid is cut off.
   - Root cause: `src/editor/gridView.ts:197-236` renders both `input.section-title-input` (missing `.meta-control-interactive` / `.no-print`) and `span.meta-value-print.print-only.section-title-print`. `src/styles/print.css:154-160` displays `.print-only` and hides `.meta-control-interactive`, leaving `.section-title-input` visible. `src/styles/layout.css:538` applies `margin-left: -0.45rem` on `.section-title-input` while `src/styles/print.css:176-183` sets `.sheet-paper { padding: 0 !important; }`.

3. **[HIGH] Mobile `390×844` chrome occupies 58.8% of the viewport — zero beats visible above the fold (`mobile-390.png`, `mobile-390-full.png`)**
   - Live metrics: `innerWidth: 390, scrollWidth: 390, horizOverflow: false`, **`headerHeight: 324.09px`** (38.4%), **`dockHeight: 172.19px`** (20.4%) → **`496.28px / 844px`** consumed by fixed/sticky chrome.
   - Visually observed in `mobile-390.png`: Only metadata inputs show between the sticky maroon header and bottom keypad dock.
   - In `mobile-390-full.png`, beats 7–12 of Ektaal scroll horizontally off-screen without a visible scrollbar hint. (Positive: `delBtnOpacity: "1", delBtnVisibility: "visible", delBtnDisplay: "flex"` — delete button IS reachable without hover!)

4. **[HIGH] Fixed bottom keypad dock overlaps the bottom of the page / Notation Legend (`probe-initial.png`)**
   - Live metrics at `1440×900`: `bodyPaddingBottom: "0px"`, `mainPaddingBottom: "0px"`, `legendBottom: 793.67px`, `dockTop: 751.81px` — **41.86px overlap** hiding the bottom row of the Notation Legend (and partially caused by the permanently visible `.kan-picker-bar` adding 40px to `dockHeight: 148.19px`).

5. **[HIGH] Jagged horizontal row baseline across beats when a beat has a Group arc (`yaman-line2-ornaments-zoom.png`, `rupak-bhairavi.png`)**
   - Visually observed in `yaman-line2-ornaments-zoom.png`: Beats 2 (`या`), 4 (`ना`), and 9 (`ज`) have Group arcs (`Ardhachandra`), making their `.cell-swara` taller than neighbors. Because `.beat-cell` is a vertical flex column (`src/styles/notation.css:87-94`), **each beat shifts its own Lyric, Taal (`×`, `2`, `0`, `3`), and Theka rows downward independently**, creating a jagged staircase across the bottom of the avartan.
   - Same visible offset on `rupak-bhairavi.png` Line 2 Beat 6 (`3` sits lower than `×/0` and `2`).

6. **[MEDIUM] Tanpura volume slider initializes to `"0"` visually despite `DEFAULT_PREFS.volume = 0.35`**
   - Live probe: `initTanpuraVol: { value: "0", min: "0", max: "1", step: "0.05", attrVal: null, ls: null }`.
   - Root cause: `src/ui/dom.ts:101-103` assigns `node.value = options.value` (`"0.35"`) **before** `src/ui/dom.ts:114-121` sets `min`/`max`/`step` attributes (`0`/`1`/`0.05`). Because a fresh HTML `<input type="range">` defaults to `min=0, max=100, step=1`, assigning `"0.35"` silently rounds down to `"0"`!

7. **[MEDIUM] Chaugun Beat 9 overflows horizontally & adjacent multi-note swaras lack visual spacing (`yaman-line2-ornaments-zoom.png`)**
   - Live metrics on Beat 9 (`नि़ रे ग म॑`): `cellScrollWidth: 74, cellClientWidth: 70` (4px horizontal overflow).
   - Visually observed in `yaman-line2-ornaments-zoom.png`: The right side of Beat 9's Group arc (`Ardhachandra`) cuts **across the vertical hairline border into Beat 10**.
   - Visually observed across Beats 2 (`निरे`), 3 (`गम॑`), 4 (`म॑ग`), 9 (`निरेगम॑`), and Rupak Line 2 Beat 6 (`रे॒ग॒`): Keypad clicks insert notes with no horizontal space/gap between adjacent `.swara-note` spans, causing Devanagari notes to visually fuse together like Hindi words (`गम॑`, `निरेगम॑`).

8. **[MEDIUM] `Split 8+8 view` silently hides cross-beat Meend SVG arcs (`x-meend-single.png` vs `x-meend-split8.png`)**
   - Live probe: Single-row rendered `paths: ["M 65 34 Q 125 14 185 34"]` cleanly above beats 2–4 (`x-meend-single.png`). After checking `#prefSplit16` (`8+8` grid: `145px × 8`), **`svgCountAfterSplit: 0`** (`x-meend-split8.png` shows `ग म प` with NO Meend arc!).

9. **[MEDIUM] Unstyled Rupak explanation text & zero spacing on Display Options checkboxes (`rupak-bhairavi.png`, `probe-initial.png`, `desktop-yaman.png`)**
   - Visually observed in `rupak-bhairavi.png`: The Rupak `×/0` explanation renders as huge unstyled 16px dark body text directly below the metadata inputs with no muted caption box/padding.
   - Live probe on `.meta-prefs-bar`: `display: "block", gap: "normal"`. Visually observed in `probe-initial.png`, `desktop-yaman.png`, and `ektaal-bhairav.png`: `[ ] Show Theka bols[ ] Split 8+8 view[x] Notation legend` are jammed tightly together with zero horizontal gap.

10. **[LOW/POLISH] Minor layout & UX rough edges**
    - `.section-title-input` (`src/styles/layout.css:534-536`, `flex: 1 1 auto; max-width: 420px`) pushes the `16 matras` / `7 matras` / `12 matras` pill awkwardly far away from the section title.
    - Desktop header at `1440×900` wraps onto 2 rows (`probe-initial.png`), leaving wide empty maroon space on row 1 and reducing visible sheet height.
    - Keypad `Clear` button eraser icon sits directly against the word `Clear` with almost 0px gap (`probe-initial.png`).
    - Cross-beat Meend (`X-Meend`) requires a 2-click toggle flow (`start beat -> X-Meend -> end beat -> X-Meend`); toast accurately explains this, though a musician naturally expects clicking the end beat directly to complete the slur.
    - On mobile `390px`, `input#metaTitle` clips long titles horizontally while editing (`mobile-390.png`: `Raga Bhairav — Ektaal Bandish: M`).
    - Note on `desktop-yaman.png` & `ektaal-bhairav.png`: Playwright `fullPage: true` captures the `position: fixed` keypad dock mid-page (expected Chromium behavior for fixed elements in full-page captures).

### 1.2 Verified Passing Checks (What Works Great!)

- **Console / Page / Network health**: `consoleErrors: []`, `pageErrors: []`, `failedReqs: []` across all 3 scripts, PDF export, print preview, and mobile resize.
- **Self-hosted Fonts**: `Inter` (400–700) and `Noto Sans Devanagari` (400–700) ALL loaded cleanly (`status: "loaded"`) with crisp Devanagari shaping and zero tofu boxes.
- **Script 1 — Yaman in Teentaal (`× 2 0 3`)**:
  - Exact Teentaal markers `× | 2 | 0 | 3` and exact 16-beat Devanagari Theka bols (`धा धिं धिं धा ...`).
  - **`stacked-marks-zoom.png`**: Beat 13 (`Taar→Tivra`) and Beat 14 (`Tivra→Taar`) produce **identical canonical DOM** (`<span class="swara-note" data-alteration="tivra" data-octave="1">म</span>`) with crisp maroon Tivra hairline tick strictly **inner** and crisp circular Taar dot strictly **outer**!
  - Leading Kan (`नि़सा`) renders cleanly as crisp superscript with maroon Mandra dot/glyph.
- **Script 2 — Bhairavi in Rupak (`×/0 2 3`)**:
  - Exact Bhatkhande markers: Beat 1 **`×/0`**, Beat 4 **`2`**, Beat 6 **`3`**.
  - Clean `Komal→Mandra` vs `Mandra→Komal` produce identical canonical DOM (`data-alteration="komal" data-octave="-1"`) with Komal bar strictly **inner** and Mandra dot strictly **outer**!
  - Re-clicking `Komal` on selected `ग॒` toggles it cleanly OFF (`ग`) with zero duplicate nested spans.
  - Applying `Komal` to `सा` displays a respectful, accurate Hindustani toast: `"In Hindustani classical music, Sa (सा) is an achal (immovable) swara and has no komal form. Komal applies to Re, Ga, Dha, and Ni."`
  - Tanpura includes all 12 keys including **`B (Safed 7)`**, tunings **`Sa–Pa` / `Sa–Ma` / `Sa–Ni`**, and rapid OFF→ON toggle (`40ms`) keeps `aria-pressed="true"` cleanly!
- **Script 3 — Bhairav & Puriya Dhanashri in Ektaal (`× 0 2 0 3 4`)**:
  - Exact Ektaal markers `× 0 2 0 3 4`.
  - Multi-char Roman typing with `Komal` + `Mandra` pending (`Re Ga`) yields `<span class="swara-note" data-alteration="komal" data-octave="-1">Re</span> Ga` — `Re` gets both marks, `Ga` stays plain outside!
  - Non-destructive live transliteration (`Sa` ↔ `अ` ↔ `S` ↔ `अ`) preserves every single Komal, Mandra, Tivra, and Tivra+Taar mark across Bhairav & Puriya Dhanashri!
  - Undo/Redo: `Ctrl+Z` while focused inside a cell reverted only `'X'` (leaving sections & titles intact!); blurred `Ctrl+Z` reverted section title → section creation; `Ctrl+Shift+Z` redid section creation; metadata `Raga` reverted cleanly on `Ctrl+Z`!
  - Arrow navigation: `ArrowRight` moves beat-to-beat inside Swara row (`beat 1 swara → beat 2 swara`); `ArrowDown` moves Swara ↔ Lyric (`beat 2 swara → beat 2 lyric`).
  - Free-time Alaap (`+ आलाप (Alaap)`) renders cleanly with `Free-time (Anibaddha)` badge, 2 editable phrase lines, and 0 taal symbol rows!
  - Taal-switch truncation guard (`12 → 7`): Modal clearly warned `"affects 10 filled beat(s) across 2 line(s) in 1 section(s)"` with `Cancel`, `Truncate (Undoable)`, `Reflow (Keep All Notes)`. Clicking `Cancel` preserved all 12 beats and reverted dropdown to `ektaal`.
  - Save `.swarlipi`: `Raga_Bhairav_Ektaal_Bandish_Morning_1.swarlipi` (`schemaVersion: 2`, `:` and `/` stripped cleanly).
  - Malformed JSON rejected cleanly with toast `"Invalid project file: Project file is not valid JSON."` leaving composition untouched.
  - Export PDF downloaded **`Raga_Bhairav_Ektaal_Bandish_Morning_1.pdf`** (`447,681 bytes`, header `%PDF-1.3`, zero errors).
  - Print styles verified: white background (`rgb(255, 255, 255)`), header/dock/line-actions hidden (`display: none`).
  - Single-row cross-beat Meend (`x-meend-single.png`) renders a crisp, elegant maroon Bezier arc!

---

## 2. Logic Chain

1. Defects #1 (`.kan-picker-bar` stuck open), #2 (print duplicate headings + left-edge clip), #3 (mobile 58.8% chrome height), #4 (dock overlapping Notation Legend), and #5 (jagged row baselines) were **directly observed both visually in live screenshots and quantitatively via computed layout metrics**.
2. Defect #6 (`tanpuraVolume.value === "0"` despite default `0.35`) was **reproduced on a fresh `localStorage` load** and traced directly to property-before-attribute assignment order in `src/ui/dom.ts:101-121`.
3. Defects #7 (Chaugun Beat 9 4px overflow + zero visual note spacing), #8 (`Split 8+8 view` hiding cross-beat Meend SVGs), and #9 (unstyled Rupak note + jammed checkboxes) were **directly reproduced and screenshotted**.
4. Therefore, although the **underlying architecture, musicology, data safety, and typography are production-grade**, shipping without fixing these CSS/print/mobile/default-UI regressions would immediately break first-impression trust for any real classical musician printing a bandish, opening the app on a phone, or reading a dense taan!

### Recommended Minimal Fixes (Actionable for Engineering Team)
1. **`src/styles/base.css`**: Add `[hidden] { display: none !important; }` (immediately fixes #1 and helps #3/#4!).
2. **`src/styles/print.css` & `src/editor/gridView.ts`**: Add `meta-control-interactive` (or `no-print`) to `.section-title-input` and reset `margin-left: 0` in print; give `.sheet-paper` small safe horizontal padding or ensure `@page` margins aren't zeroed on clipped elements (fixes #2!).
3. **`src/styles/layout.css`**:
   - Add sufficient `padding-bottom` on `.app-shell` (dynamically matched or generous `~130–160px`) so the dock never covers the Notation Legend (fixes #4!).
   - Style `.meta-prefs-bar` as `display: flex; flex-wrap: wrap; gap: 0.75rem 1.25rem; align-items: center;` and `.meta-toggle-label` with `display: inline-flex; align-items: center; gap: 0.35rem;` (fixes #9!).
   - Style `.legend-rupak-note` / Rupak banner as a subtle small muted callout box (fixes #9!).
   - Give `.keypad-btn` `gap: 0.3rem;` so the eraser icon has breathing room before `Clear` (fixes #10!).
   - Make `.section-title-input` `flex: 0 1 auto;` (or compact width) so the `16 matras` pill sits right beside the title (fixes #10!).
   - Collapse or compact mobile header controls at `<= 640px` (e.g., collapsible toolbar/menu or single compact icon bar) so the notation grid is visible above the fold on `390×844` (fixes #3!).
   - On desktop `>= 1280px`, allow header items on 1 clean row (fixes #10!).
4. **`src/ui/dom.ts`**: Apply `options.attrs` (such as `min`, `max`, `step`) **before** setting `node.value` so range inputs honor fractional defaults like `0.35` (fixes #6!).
5. **`src/styles/notation.css` & `src/editor/gridView.ts`**:
   - Align the 4–5 rows across all beats using CSS `subgrid` or separate horizontal grid rows (instead of independent per-beat vertical flex columns) so Lyric, Taal (`× 2 0 3`), and Theka baselines stay ruler-straight across the whole avartan even when one beat has a Group arc or wraps! (fixes #5!).
   - Add subtle horizontal margin between consecutive `.swara-note` / swara tokens inside `.cell-swara` (e.g., `.cell-swara .swara-note { margin: 0 0.14em; }`) and slightly tighter font/padding inside dense beats (`>= 4` notes) so Chaugun `नि़ रे ग म॑` doesn't clip Beat 10 and notes remain visually distinct (fixes #7!).
6. **`src/editor/meendOverlay.ts` (or Split 8+8 view)**: Render cross-beat Meend SVG overlays inside split `8+8` sub-grids too (splitting arcs across row wraps if needed) instead of dropping them (fixes #8!).

---

## 3. Caveats

- I tested only headless Playwright Chromium (Linux); Safari/WebKit and real physical iOS/Android touch keyboards/safe-area insets were not directly exercised.
- Audio waveform output of the Tanpura drone was verified via DOM/ARIA state and `localStorage`/source inspection (`--autoplay-policy=no-user-gesture-required`); subjective acoustic ear testing of timbre was not performed.
- I did NOT inspect the rendered pages inside the downloaded `Raga_Bhairav_Ektaal_Bandish_Morning_1.pdf` image-by-image (only confirmed `447,681 bytes`, valid `%PDF-1.3` header, and zero console errors); `@media print` was visually inspected directly via `print-preview.png`.
- Did not re-verify Script 2's accidental Beat 1 pending-`komal` contamination in isolation because Script 3 cleanly proved `Komal→Mandra` and `Mandra→Komal` are identical when run cleanly.

---

## 4. Conclusion

**Verdict: `REQUEST_CHANGES`**

Swarlipi-Studio's core engine is genuinely **excellent** — authentic Bhatkhande musicology (`×/0 | 2 | 3`, 14 taals, Devanagari Theka bols, Hindustani validity toasts, Free-time Alaap), museum-grade stacked mark geometry (`म॑ं`, `ध़॒`), multi-char Roman caret safety, non-destructive live transliteration, real undo/redo, Taal-switch protection, strict `.swarlipi` validation, crisp self-hosted fonts, working PDF export, and zero runtime errors.

However, **5 high-visibility layout/CSS/print/mobile defects** (permanently open `.kan-picker-bar`, duplicate & left-clipped print section headings, 58.8% chrome on `390×844` mobile, dock overlapping the Notation Legend, jagged row baselines under Group arcs) plus **4 medium defects** (Tanpura slider defaulting visually to `0`, Chaugun Beat 9 overflow & tight multi-note spacing, `Split 8+8 view` hiding cross-beat Meend arcs, unstyled Rupak banner & jammed checkboxes) make the current build feel unpolished to a real musician. All fixes are surgical, low-risk, and straightforward to verify!

---

## 5. Verification Method

1. Visually inspect all screenshots in `/home/antigravity/Adityatandp/Swarlipi-Studio/.agents/teamwork/challenger_musician_m5_2/` (`probe-initial.png`, `desktop-yaman.png`, `stacked-marks-zoom.png`, `yaman-line2-ornaments-zoom.png`, `rupak-bhairavi.png`, `ektaal-bhairav.png`, `print-preview.png`, `mobile-390.png`, `mobile-390-full.png`, `x-meend-single.png`, `x-meend-split8.png`).
2. Confirm exact root causes in read-only source files:
   - `src/styles/layout.css:708-709` + `src/styles/base.css` (missing `[hidden] { display: none !important; }`)
   - `src/editor/gridView.ts:197-236` + `src/styles/print.css:154-183` + `src/styles/layout.css:538` (duplicate print headings + left-edge clip)
   - `src/ui/dom.ts:101-121` + `src/plugins/builtin-tanpura/index.ts:585-600` (`value` assigned before `min`/`max`/`step`)
   - `src/styles/notation.css:87-94` (per-beat vertical flex causing jagged baselines)
   - `src/ui/metadataBar.ts:197-217` (unstyled `.meta-prefs-bar` checkboxes)
3. After fixes are applied and rebuilt (`npm run build`), re-run Playwright live probes at `1440×900`, `390×844`, and `@media print` and confirm:
   - `.kan-picker-bar` is hidden on load (`display: none`) and toggles cleanly on `Kan` / `×`.
   - `tanpuraVolume.value === "0.35"` on fresh load.
   - `print-preview.png` shows each section heading exactly once with zero left-edge clipping.
   - `yaman-line2-ornaments-zoom.png` keeps Lyric, Taal, and Theka rows aligned on flat horizontal baselines, Beat 9 Chaugun stays inside its borders, and adjacent swaras have clean visual separation.
   - `Split 8+8 view` preserves cross-beat Meend arcs.
   - `mobile-390.png` shows notation beats comfortably above the fold with compact chrome.
   - Notation Legend is fully visible above the bottom keypad dock when scrolled to bottom.
4. **Invalidation conditions**: Any code change in `src/styles/`, `src/ui/dom.ts`, `src/editor/gridView.ts`, or `src/editor/meendOverlay.ts` requires re-running the live visual verification above.

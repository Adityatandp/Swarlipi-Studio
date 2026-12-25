# Swarlipi Studio — Hindustani Classical Domain Specification & Musician UX Review

**Type:** Hard Handoff (Read-Only Domain Specification Mining & User-Representative Review)
**Author Role:** Hindustani Classical Musician, Composer & Bhatkhande Notation Scholar (`spec_miner_musician_1`)
**Timestamp:** 2026-12-25T13:16:00Z
**Repository Reviewed:** `/home/antigravity/Adityatandp/Swarlipi-Studio` (`index.html`, `README.md`, `tests/modifiers.test.html`, `tests/pdf-pagination.test.js`, `.agents/teamwork/ORIGINAL_REQUEST.md`)

---

## 1. Observation

Direct observations from the repository and authoritative musicological/Unicode sources:

### 1.1 Existing Codebase Facts (`index.html`, `README.md`, `tests/*`)
- **`README.md:13`**: `"Bhatkhande Notation Grid: Structured Vibhag-based layout with Sam (×), Tali (2, 3, etc.), and Khali (० / 0) markers."` — Uses both Devanagari `०` and ASCII `0`, whereas `index.html:608-617` uses ASCII `0` exclusively and ASCII uppercase `X` (not `×`) for Sam.
- **`README.md:30`**: `"Place the editor file in a folder and name it index.html (for example, rename swarlipi_editor.html)."` — Stale reference; file is already `index.html`.
- **`index.html:2`**: `<html lang="hi">` wraps a primarily English UI with bilingual Devanagari labels.
- **`index.html:110-124`**: `.cell-swara` has fixed `height: 54px; line-height: 1.2;` and `font-size: 1.15rem;`.
- **`index.html:127-140`**: `.cell-lyric` has fixed `height: 34px;` and `font-size: 1.12rem;`.
- **`index.html:162-215`**:
  - `.komal` uses CSS `text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1.8px;`.
  - `.tivra::before` uses Devanagari Danda `'।'` (`U+0964`) at `top: -0.68em; font-size: 0.65em;`.
  - `.dot-above::before, .taar::before` uses bullet `'•'` (`U+2022`) at `top: -0.62em; font-size: 0.6em;`.
  - `.dot-below::after, .mandra::after` uses bullet `'•'` (`U+2022`) at `bottom: -0.58em; font-size: 0.6em;`.
  - Lines `198-201`: `.tivra .dot-above::before, .tivra .taar::before, .dot-above .tivra::before, .taar .tivra::before { top: -1.2em; }` — whichever modifier is nested *innermost* gets pushed upward to `-1.2em`, reversing the vertical stack order depending on click order.
- **`index.html:218-255`**:
  - `.swara-group` uses `border-bottom: 2px solid #2c1e16; border-bottom-left-radius: 50% 10px; border-bottom-right-radius: 50% 10px;`.
  - `.swara-meend` uses `border-top: 2px solid #8c2d19; border-top-left-radius: 50% 12px; border-top-right-radius: 50% 12px;`.
  - `.swara-kan` uses `font-size: 0.68em; vertical-align: super; top: -0.18em; margin-right: 1px;` (leading superscript only).
- **`index.html:410-422`**: `#tanpuraKey` offers 11 chromatic pitches from `C` (`130.81`) to `A#` (`233.08`), omitting `B` (`246.94 Hz`).
- **`index.html:495-511`**: Only 5 section preset buttons: `स्थायी (Sthayi)`, `अंतरा (Antara)`, `संचारी (Sanchari)`, `आभोग (Abhog)`, `तान / आलाप (Taan / Alaap)`.
- **`index.html:608-617`**: `TAALS` contains 8 presets (`teentaal`, `ektaal`, `jhaptaal`, `rupak`, `dadra`, `keherwa`, `deepchandi`, `bhajani`). Line `612`: `rupak: { name: 'Rupak (7 Matras)', beats: 7, vibhags: [0, 3, 5], symbols: { 0: '0', 3: '1', 5: '2' } }`.
- **`index.html:769-772` & `1143-1146`**: `updateMeta` and section `titleInput` call `saveAutoSave()` without `pushHistory()`.
- **`index.html:774-789`**: `handleTaalChange` slices `av.swaras.slice(0, targetBeats)` and `av.lyrics.slice(0, targetBeats)` silently without confirmation or warning.
- **`index.html:791-795`**: `toggleScript()` flips `state.script`, calls `saveAutoSave()` and `renderKeypad()`, does **not** transliterate existing notes in the grid, and `#btnScript` (`index.html:400-402`) always displays static `"अ / A"` regardless of active mode.
- **`index.html:832-887`**: `insertKanNote` and `applyNotationWrap` do not check `selectedCell.field === 'swaras'` or `selectedCell.el.isConnected` (unlike `insertSwara` at line `918`), and check only `el.contains(sel.anchorNode)` rather than both `range.startContainer` and `range.endContainer`.
- **`index.html:906-915`**: `makeModifiedSwara` wraps text in nested `<span>` elements in `pendingModifiers` (`Set`) insertion order, and `handleSwaraBeforeInput` (`lines 990-991`) / `finishSwaraComposition` (`lines 1036-1037`) collapse the caret to the end of the *outer* `note` span rather than the innermost text node.
- **`index.html:922-925`**: `insertSwara` without pending modifiers inserts `swara + ' '` (trailing space).
- **`index.html:1066-1096`**: `applyModifier` unconditionally wraps highlighted selections in a new `<span>` (no toggle-off, no mutual exclusivity).
- **`index.html:1104-1113` & `1204`**: `state.sections[].avartans[].swaras[b]` stores raw HTML strings (`el.innerHTML`) and writes them directly back via `swaraDiv.innerHTML = av.swaras[b] || ''` (stored XSS vector and tight UI-to-data coupling).
- **`index.html:1182-1186`**: `.avartan-wrapper` uses `overflow-x-auto` and `.avartan-grid` uses `min-w-[660px]` with `gridTemplateColumns: repeat(${taal.beats}, minmax(38px, 1fr))`.
- **`index.html:1261`**: Row delete button uses `opacity-0 group-hover:opacity-100` (unreachable visually on touchscreens and keyboard focus).
- **`index.html:1296-1330`**: `saveProjectFile` synchronously calls `URL.revokeObjectURL(a.href)` immediately after `a.click()`; `openProjectFile` validates only `loaded && Array.isArray(loaded.sections)`; filename sanitization `(state.title || 'swarlipi_composition').trim().replace(/\s+/g, '_')` fails on whitespace-only titles and leaves invalid OS path characters (`/\:*?"<>|`).
- **`index.html:1355-1456`**: `getPdfPageRanges` divides by `Math.ceil(containerWidth)` instead of `containerWidth`; `makePageCanvas` does not fill white before JPEG conversion; `ranges[0]` accessed without checking `ranges.length > 0`.
- **`index.html:1474-1534`**: `startTanpura` creates `[1, 1.5, 2]` (Sa-Pa-Sa only, no Sa-Ma or Sa-Ni), hardcodes `gain` to `0.08` with no volume slider, leaks `tanpuraGain` without disconnecting; `stopTanpura` mutates shared `tanpuraOscs` inside a `320ms` `setTimeout` (rapid off/on race kills the new drone while leaving old oscillators running).
- **`index.html:1537-1545`**: Global `keydown` checks `(e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z'` without `!e.shiftKey`, so `Ctrl+Shift+Z`/`Cmd+Shift+Z` triggers `undo()` instead of `redo()`, and hijacks cell-level typing undo.
- **`tests/modifiers.test.html:61-107`**: Exhaustively tests all `1..15` bitmasks and all `24` permutations of `['komal', 'tivra', 'taar', 'mandra']` — including musically contradictory combinations (`komal + tivra`, `taar + mandra`) — and explicitly asserts that `inner` and `parentElement` have different `::before` `top` values (`lines 94-95`), without verifying *which* mark is closer to the glyph.

### 1.2 Verified External Standards & References
- **Rupak Taal Marking (Verified via web search citing Bhatkhande's *Kramik Pustak Malika* Part 2 & Part 5, *Sangeet Visharad* (1954), *Taal Parichay*, Martin Clayton, NCERT, Tanarang, DigiTabla):**
  - *Bhatkhande's Kramik Pustak Malika* (Part 2 taal table & Part 5), *Sangeet Visharad* (1954), *Taal Parichay*, and *Kathak Nritya Parichay* put Sam (`×`) on matra 1 and number the claps on matras 4 and 6 as **`2`** and **`3`**.
  - Martin Clayton (*Time in Indian Music*) and `musicsheets.in/taals/rupak` write matra 1 as **`×/0`** (marking the simultaneous Sam and Khali), with **`2`** on matra 4 and **`3`** on matra 6.
  - NCERT, Tanarang, DigiTabla, and Gangolli write **`0`** on matra 1 and number the claps **`1`** and **`2`**.
  - Physical hand pattern is identical in all systems: **Wave (matra 1) → Clap (matra 4) → Clap (matra 6)**.
- **Standard Taal Structures (Verified via web search against MusicSheets, Sangat, KKSongs, Bhatkhande/Sangeet Visharad citations):**
  - Teentaal (16: 4+4+4+4, `X 2 0 3`), Ektaal (12: 2+2+2+2+2+2, `X 0 2 0 3 4`), Jhaptaal (10: 2+3+2+3, `X 2 0 3`), Rupak (7: 3+2+2, `×/0 2 3`), Dadra (6: 3+3, `X 0`), Keherwa (8: 4+4, `X 0`), Dhamar (14: 5+2+3+4, `X 2 0 3`), Chautaal (12: 2+2+2+2+2+2, `X 0 2 0 3 4`), Ada Chautaal (14: 2×7, `X 2 0 3 0 4 0`), Deepchandi (14: 3+4+3+4, `X 2 0 3`), Tilwada (16: 4+4+4+4, `X 2 0 3`), Sultaal/Sooltaal (10: 2×5, `X 0 2 3 0`), Bhajani (8: 4+4, `X 0`), Jhoomra (14: 3+4+3+4, `X 2 0 3`).
- **Unicode Standard Code Points (Verified via web search on Compart / Codepoints / FileFormat):**
  - `U+0951`: `DEVANAGARI STRESS SIGN UDATTA` (Nonspacing Mark `Mn`, Combining Class `230` Above) — used for Tivra Ma (`म॑`).
  - `U+0952`: `DEVANAGARI STRESS SIGN ANUDATTA` (Nonspacing Mark `Mn`, Combining Class `220` Below) — used for Komal swaras (`रे॒ ग॒ ध॒ नि॒`).
  - `U+093D`: `DEVANAGARI SIGN AVAGRAHA` (`ऽ`, Letter `Lo`) — vowel prolongation / sustain sign.
- **Tanpura Tuning Standards (Verified via web search):**
  - Traditional 4-string tanpura: String 1 = low `Pa` (`3/4`), or low `Ma` (`2/3`) for Pa-varjya ragas (e.g., Malkauns, Bageshri, Chandrakauns), or low `Ni` (`15/16`) for Pa- and Ma-varjya / Ni-prominent ragas (e.g., Marwa, Puriya, Sohni); Strings 2–3 = Madhya `Sa` (`1`); String 4 = Mandra `Sa` (`0.5`).

---

## 2. Logic Chain

1. **Resolution of Rupak Marker Question (`×/0 | 2 | 3` vs `0 | 2 | 3` vs `0 | 1 | 2`):**
   - From Observation 1.2, Bhatkhande's own *Kramik Pustak Malika* numbers the vibhags sequentially starting from Sam as 1st vibhag (`×`), making the claps on matras 4 and 6 Tali **`2`** and Tali **`3`**, even though Sam in Rupak uniquely carries a Khali *wave*.
   - Why `0 | 1 | 2` exists: NCERT school textbooks and a few modern online charts drop `×` on beat 1, write `0`, and then count *only claps* starting from `1` (`1, 2`).
   - **Authoritative Recommendation:** Default Rupak to **`{ 0: '×/0', 3: '2', 5: '3' }`** (matching authentic Bhatkhande vibhag numbering *and* explicitly showing that beat 1 is both Sam and Khali — eliminating the classic beginner mistake of clapping on beat 1 or losing Sam!). If a single glyph is ever required for ultra-narrow mobile print layouts, degrade to **`0 | 2 | 3`** with a distinct Sam border/badge rather than `0 | 1 | 2`. Add a subtle tooltip/legend note explaining the NCERT `0 / 1 / 2` equivalence so teachers from either tradition feel supported. (Optional future preference setting: `"Taal marker style: Bhatkhande (×/0, 2, 3) / School-text NCERT (0, 1, 2)"`.)

2. **Resolution of Khali Symbol (`0` vs `०`) & Sam Symbol (`×` vs `X`):**
   - From Observation 1.1 (`README.md:13` vs `index.html:609-616`), mixing Devanagari `०` with ASCII numerals `1..16` and `2, 3, 4` creates typographic inconsistency, and `०` visually resembles a small circle/degree/nukta in sans-serif fonts.
   - **Authoritative Recommendation:** Use **ASCII `0`** consistently across `TAALS`, UI grid, tooltips, PDF export, and `README.md`. Replace ASCII uppercase `X` with the proper typographic multiplication sign **`×` (`U+00D7`)** for Sam (which matches Bhatkhande print typography and `README.md:13`, never confuses with Roman letter X, and scales cleanly at `font-weight: 700`). Reserve Devanagari digits (`० १ २ ३ ४ ...`) strictly for a future *all-Devanagari numerals* display preference where matra numbers, tali numbers, and khali switch *together*.

3. **Why Current Raw-HTML Data Model Must Be Replaced for Production Scalability:**
   - Because `swaras[b]` saves `el.innerHTML` (`index.html:1108`), it directly causes (a) stored XSS (`index.html:1204`), (b) broken Devanagari ↔ Roman conversion (`index.html:791-795`), (c) click-order-dependent modifier stacking (`index.html:906-915`), and (d) impossible future features (transposition, audio playback, MIDI, Paluskar/Staff notation adapters).
   - **Architectural Conclusion:** Store each beat as **structured semantic notation tokens** (JSON AST, versioned with `schemaVersion`), and render DOM/SVG/Unicode/PDF from those tokens deterministically.

4. **Canonical Stacked Modifier Vertical Order:**
   - In Bhatkhande notation, **pitch identity (Vikrit: Komal / Tivra)** binds *tightest* to the swara letter, **register/octave (Saptak: Mandra / Taar / Ati-Mandra / Ati-Taar)** sits *outside* the pitch mark, and **rhythmic/phrasing slurs (Matra Group / Meend)** span *outside* all single-note marks.
   - Therefore, click order MUST NEVER affect visual stacking.

5. **Authentic Raga Alignment for Acceptance Tests:**
   - Note a crucial musicological fact regarding the prompt's example `"Raga Yaman in Teentaal with Komal/Tivra/Mandra/Taar..."`: **Pure Raga Yaman (Kalyan Thaat) contains NO Komal swaras** (`सा रे ग म॑ प ध नि` only — `म॑` is Tivra, all others Shuddha). Writing Komal notes inside a "Raga Yaman" bandish would fail any knowledgeable Hindustani musician's sniff test!
   - Therefore, **Test Script 1 (Yaman, Teentaal)** authentically exercises Tivra `म॑`, Mandra `नि़ ध़`, Taar `सां रें गं`, Kan, Meend, Dugun/Chaugun Groups, Sustain `-`, Avagraha `ऽ`, and Lyrics. **Test Script 2 (Bhairavi, Rupak)** exercises Komal `रे॒ ग॒ ध॒ नि॒` including Komal+Mandra (`ध़॒`, `नि़॒`) and `×/0 | 2 | 3`. **Test Script 3 (Bhairav, Ektaal)** exercises Komal `रे॒ ध॒` + Andolan + Mandra/Taar + Roman↔Devanagari switching + section edits + Taal-switch truncation warning, **plus** an explicit short **Raga Puriya Dhanashri / Stress-Test appendix line** (`सा रे॒ ग म॑ प ध॒ नि सां म॑ं`) that authentically combines **both Komal (`रे॒`, `ध॒`) and Tivra (`म॑`) AND Tivra+Taar (`म॑ं`)** in a single genuine Hindustani raga!

---

## 3. Authoritative Bhatkhande Notation Specification

### 3.1 Complete Standard Taal Table (All 12 Requested + Existing `Bhajani` + High-Value `Jhoomra`)

*Note: `vibhags` and `symbols` keys are **0-indexed beat positions** matching `index.html` convention. Every matra count, vibhag division, tali/khali marker, and bol below is verified.*

| # | Taal Key | Display Name | Matras | Divisions | `vibhags` (0-idx) | `symbols` (0-idx) | Classic Theka (Devanagari) | Classic Theka (Roman) | Primary Use / Laya / Drum |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `teentaal` | Teentaal (तीनताल) | 16 | 4+4+4+4 | `[0, 4, 8, 12]` | `{ 0: '×', 4: '2', 8: '0', 12: '3' }` | धा धिं धिं धा \| धा धिं धिं धा \| धा तिं तिं ता \| ता धिं धिं धा | Dha Dhin Dhin Dha \| Dha Dhin Dhin Dha \| Dha Tin Tin Ta \| Ta Dhin Dhin Dha | Khayal, Tarana, Gat, Tabla solo (Madhya/Drut) — Tabla |
| 2 | `ektaal` | Ektaal (एकताल) | 12 | 2+2+2+2+2+2 | `[0, 2, 4, 6, 8, 10]` | `{ 0: '×', 2: '0', 4: '2', 6: '0', 8: '3', 10: '4' }` | धिं धिं \| धागे तिरकिट \| तू ना \| क ता \| धागे तिरकिट \| धिं ना | Dhin Dhin \| DhaGe TiRaKiTa \| Tu Na \| Kat Ta \| DhaGe TiRaKiTa \| Dhin Na | Bada Khayal (Vilambit) & Chhota Khayal / Tarana (Drut) — Tabla |
| 3 | `jhaptaal` | Jhaptaal (झपताल) | 10 | 2+3+2+3 | `[0, 2, 5, 7]` | `{ 0: '×', 2: '2', 5: '0', 7: '3' }` | धी ना \| धी धी ना \| ती ना \| धी धी ना | Dhi Na \| Dhi Dhi Na \| Ti Na \| Dhi Dhi Na | Madhya Khayal, Sargam, Gat, Kathak — Tabla |
| 4 | `rupak` | Rupak (रूपक) | 7 | 3+2+2 | `[0, 3, 5]` | `{ 0: '×/0', 3: '2', 5: '3' }` *(see §2.1)* | तिं तिं ना \| धिं ना \| धिं ना | Tin Tin Na \| Dhin Na \| Dhin Na | Khayal, Gat, Ghazal, Bhajan (all layas) — Tabla |
| 5 | `dadra` | Dadra (दादरा) | 6 | 3+3 | `[0, 3]` | `{ 0: '×', 3: '0' }` | धा धी ना \| धा ती ना | Dha Dhi Na \| Dha Ti Na | Dadra, Thumri, Bhajan, Folk, Ghazal — Tabla/Dholak |
| 6 | `keherwa` | Keherwa (कहरवा) | 8 | 4+4 | `[0, 4]` | `{ 0: '×', 4: '0' }` | धा गे न ति \| न क धि न | Dha Ge Na Ti \| Na Ka Dhi Na | Bhajan, Ghazal, Folk, Light classical — Tabla/Dholak |
| 7 | `dhamar` | Dhamar (धमार) | 14 | 5+2+3+4 | `[0, 5, 7, 10]` | `{ 0: '×', 5: '2', 7: '0', 10: '3' }` | क धि ट धि ट \| धा ऽ \| ग ति ट \| ति ट ता ऽ | Ka Dhi Ta Dhi Ta \| Dha – \| Ga Ti Ta \| Ti Ta Ta – | Dhamar / Holi (Dhrupad style) — Pakhawaj |
| 8 | `chautaal` | Chautaal (चौताल) | 12 | 2+2+2+2+2+2 | `[0, 2, 4, 6, 8, 10]` | `{ 0: '×', 2: '0', 4: '2', 6: '0', 8: '3', 10: '4' }` | धा धा \| दिं ता \| किट धा \| दिं ता \| तिट कत \| गदि गन | Dha Dha \| Din Ta \| KiTa Dha \| Din Ta \| TiTa KaTa \| GaDi GaNa | Dhrupad — Pakhawaj *(same frame as Ektaal, different bols)* |
| 9 | `ada_chautaal` | Ada Chautaal (आड़ा चौताल) | 14 | 2+2+2+2+2+2+2 | `[0, 2, 4, 6, 8, 10, 12]` | `{ 0: '×', 2: '2', 4: '0', 6: '3', 8: '0', 10: '4', 12: '0' }` | धिं तिरकिट \| धि ना \| तू ना \| कत ता \| तिरकिट धिं \| ना धिं \| धिं ना | Dhin TiRaKiTa \| Dhi Na \| Tu Na \| Kat Ta \| TiRaKiTa Dhin \| Na Dhin \| Dhin Na | Khayal (Vilambit / Madhya) — Tabla |
| 10 | `deepchandi` | Deepchandi (दीपचंदी) | 14 | 3+4+3+4 | `[0, 3, 7, 10]` | `{ 0: '×', 3: '2', 7: '0', 10: '3' }` | धा धिं ऽ \| धा धा तिं ऽ \| ता तिं ऽ \| धा धा धिं ऽ | Dha Dhin – \| Dha Dha Tin – \| Ta Tin – \| Dha Dha Dhin – | Thumri, Hori (also called Chanchar) — Tabla |
| 11 | `tilwada` | Tilwada (तिलवाड़ा) | 16 | 4+4+4+4 | `[0, 4, 8, 12]` | `{ 0: '×', 4: '2', 8: '0', 12: '3' }` | धा तिरकिट धिं धिं \| धा धा तिं तिं \| ता तिरकिट धिं धिं \| धा धा धिं धिं | Dha TiRaKiTa Dhin Dhin \| Dha Dha Tin Tin \| Ta TiRaKiTa Dhin Dhin \| Dha Dha Dhin Dhin | Bada Khayal (Vilambit) — Tabla *(same frame as Teentaal, slow theka)* |
| 12 | `sultaal` | Sultaal / Sooltaal (सूलताल) | 10 | 2+2+2+2+2 | `[0, 2, 4, 6, 8]` | `{ 0: '×', 2: '0', 4: '2', 6: '3', 8: '0' }` | धा धा \| दिं ता \| किट धा \| तिट कत \| गदि गन | Dha Dha \| Din Ta \| KiTa Dha \| TiTa KaTa \| GaDi GaNa | Dhrupad-ang — Pakhawaj *(note: some books write `X 0 2 3 0`)* |
| 13 | `bhajani` | Bhajani (भजनी) *(existing)* | 8 | 4+4 | `[0, 4]` | `{ 0: '×', 4: '0' }` | धिं ऽ न धिं \| धिं ना तिं ना | Dhin – Na Dhin \| Dhin Na Tin Na | Bhajan, Devotional (Keherwa variant) — Tabla/Dholak |
| 14 | `jhoomra` | Jhoomra (झूमरा) *(recommended addition)* | 14 | 3+4+3+4 | `[0, 3, 7, 10]` | `{ 0: '×', 3: '2', 7: '0', 10: '3' }` | धिं ऽधा तिरकिट \| धिं धिं धागे तिरकिट \| तिं ऽता तिरकिट \| धिं धिं धागे तिरकिट | Dhin –Dha TiRaKiTa \| Dhin Dhin DhaGe TiRaKiTa \| Tin –Ta TiRaKiTa \| Dhin Dhin DhaGe TiRaKiTa | Bada Khayal (Vilambit) — Tabla *(same frame as Deepchandi)* |

*Note on Deepchandi/Dhamar/Teentaal theka variants:* Bhatkhande's *Kramik Pustak Malika* prints slight regional variants (e.g., Deepchandi starting on `Dhin` with `Ge` on 5 and 12; Rupak `Tin` vs `Ti` on 1–2; Teentaal `Na` vs `Ta` on 13; `Ektaal` counted as 4×3 in very fast *drut*). The vibhag divisions and tali/khali markers above are the canonical Bhatkhande standards; theka bols are an optional display layer. (Also note: `Addha`/`Sitarkhani`, 16 beats `4+4+4+4`, `X 2 0 3`, is another great future preset.)

---

### 3.2 Bhatkhande Swara Visual Grammar & Canonical Modifier Ordering

#### A. Swara Pitch Forms (Vikrit)
| Category | Notes (Devanagari) | Notes (Roman Full) | Roman Compact (Future) | Bhatkhande Visual Mark | Unicode Equivalent (for plain-text/copy export) | Musical Constraint |
|---|---|---|---|---|---|---|
| **Shuddha** (Natural) | सा रे ग म प ध नि | Sa Re Ga Ma Pa Dha Ni | S R G M P D N | None | Base glyphs | All 7 swaras have Shuddha form |
| **Komal** (Flat) | रे॒ ग॒ ध॒ नि॒ | Re Ga Dha Ni (underlined) | r g d n (or underlined R G D N) | Short horizontal bar **directly below** the swara | Base + `U+0952` (Anudatta, combining class 220) | **Only** Re, Ga, Dha, Ni (`Sa`, `Pa` are achal; `Ma` has no komal) |
| **Tivra** (Sharp) | म॑ | Ma (tick above) | M (if `m`=shuddha) or M' (unambiguous!) | Short vertical hairline stroke **directly above** the swara | Base + `U+0951` (Udatta/Svarita, combining class 230) | **Only** Ma |

> **Recommendation on CSS vs Unicode for rendering:** Render Komal/Tivra/Mandra/Taar using **semantic DOM/SVG elements with controlled CSS metrics** on screen and in PDF export (because `U+0951`/`U+0952` collide with vowel matras `े`, `ि`, `ा` across different OS fonts and `html2canvas`!). Use `U+0951`/`U+0952` **only** when exporting plain Unicode text / clipboard copy. Also replace `'।'` (`U+0964`, overly tall) in `.tivra` with a crisp `1.5px–2px` wide × `0.42em` tall vertical bar, and replace `'•'` (`U+2022`, oversized) in `.taar`/`.mandra` with a crisp circular dot (`0.18em`–`0.22em` diameter).

#### B. Octave Registers (Saptak)
| Register | Symbol | Vertical Position | Visual Guidance |
|---|---|---|---|
| **Ati-Mandra** *(optional polish)* | Double dot below (`••`) | Below Komal bar (if present) | Two crisp dots side-by-side (or stacked tightly — horizontal pair is standard in print to save vertical height) |
| **Mandra** | Single dot below (`•`) | Below Komal bar (if present) | Centered under base swara glyph |
| **Madhya** | None | — | Default register |
| **Taar** | Single dot above (`•`) | Above Tivra stroke (if present) | Centered above base swara glyph (and clear of Devanagari matras like `े`, `ि`) |
| **Ati-Taar** *(optional polish)* | Double dot above (`••`) | Above Tivra stroke (if present) | Horizontal pair centered above base swara |

*Mutual exclusivity:* A single swara token belongs to **exactly one** octave register (`ati-mandra | mandra | madhya | taar | ati-taar`) and **at most one** alteration (`shuddha | komal | tivra`). Applying `tivra` removes `komal`; applying `taar` removes `mandra` (and vice versa). If a user tries to apply `komal` to `Sa`/`Pa`/`Ma` or `tivra` to a non-`Ma` note, show a non-blocking gentle toast/hint (`"In Hindustani music, Komal applies to Re, Ga, Dha, Ni"`) — or optionally allow override only in an explicit "Free/Scholar mode".

#### C. Canonical Stacked Modifier Vertical Order (STRICT — Click-Order Invariant)

```text
         ╭─────────────────────╮   ← 4. Meend arc (phrase glide, spans 2+ notes)
                   •                ← 3. Taar dot (or •• Ati-Taar)  [OCTAVE]
                   │                ← 2. Tivra vertical stroke      [PITCH]
               ᵖ  म                 ← 1. Base swara glyph (+ optional Kan superscript at upper-left/right)
                  ───               ← 2. Komal horizontal bar       [PITCH]
                   •                ← 3. Mandra dot (or •• Ati-Mandra) [OCTAVE]
         ╰─────────────────────╯   ← 4. Matra Group crescent / Ardhachandra (spans 2+ notes)
```

| Layer | Above Base (closest → farthest) | Below Base (closest → farthest) |
|---|---|---|
| 1 | Base swara glyph (+ Devanagari vowel sign) | Base swara glyph |
| 2 | **Tivra stroke** (vertical hairline tick) | **Komal bar** (horizontal line) |
| 3 | **Taar dot** (single) / **Ati-Taar** (double) | **Mandra dot** (single) / **Ati-Mandra** (double) |
| 4 | **Ornament mark** (`~` Andolan / `( )` Khatka / Gamak wavy mark) | **Matra Group arc (`◡`)** (crescent under grouped notes in 1 beat) |
| 5 | **Meend arc (`⌒`)** (curved slur over 2+ notes — may span beats!) | — |

**Verify:** Clicking `Taar` then `Tivra` on `म` MUST produce the **exact same DOM and visual vertical stack** as clicking `Tivra` then `Taar`: **Tivra tick inner (closer to `म`), Taar dot outer (above tick)**. Clicking `Mandra` then `Komal` on `ग` MUST produce the **exact same stack** as `Komal` then `Mandra`: **Komal underline inner (closer to `ग`), Mandra dot outer (below underline)**.

#### D. Ornaments, Articulations & Rhythmic Symbols
| Symbol / Concept | Bhatkhande Rendering | Usage & Musician Rules | Current App Status |
|---|---|---|---|
| **Kan / Sparsh Swara** (Grace note) | Smaller superscript (`0.65em`–`0.7em`) placed **before** main note (upper-left, *purva-lagna*, most common) or **after** (upper-right, *para-lagna*). Must support Komal/Tivra/Mandra/Taar modifiers on the Kan note itself! | E.g., `म॑प` (leading Tivra-Ma kan on Pa), `साध॒` (trailing). | Partial: leading only, plain text only, leaks into lyric cells. |
| **Meend** (Glissando / Glide) | Smooth curved arc **above** 2+ connected notes (SVG Bezier arc preferred over CSS `border-top-radius`). | **Must eventually support cross-beat spans** (e.g., `प` on beat 3 → `ग` on beat 4, or beat 16 → Sam). Single-cell CSS border flattens and clips! | Partial: single-cell only, leaks into lyric cells, clips near `.cell-num`. |
| **Matra Group (*Ardhachandra*)** | Smooth curved crescent **below** 2+ notes sharing 1 matra (Dugun = 2, Tigun = 3, Chaugun = 4, etc.). | Must sit **below** Komal underlines and Mandra dots without colliding. | Partial: single-cell CSS `border-bottom` can collide with `.komal`/`.mandra`. |
| **Khatka** (Brisk 4-note ornament) | Parentheses around target note: `(प)` (or `(धपमप)` cluster). | Standard Bhatkhande *Kramik Pustak Malika* convention. | Missing from keypad/model. |
| **Murki** (Delicate fast cluster) | Small superscript cluster or curved bracketed 2–4 note phrase (e.g., `ᵖᵈᵖᵐ` or `(धपमप)`). | Distinct from Khatka in performance nuance; can share ornament wrapper with type tag. | Missing from keypad/model. |
| **Andolan** (Slow, gentle oscillation) | Horizontal wavy tilde **`~`** / `∿` under or beside note (e.g., `ग॒~`, `ध॒~`). | Signature of ragas like Darbari Kanada (`ग॒`, `ध॒`), Bhairav (`रे॒`, `ध॒`), Miya Malhar. | Missing from keypad/model. |
| **Gamak** (Forceful, weighted shake) | Double wave **`≈`** or bold zig-zag mark (`~` bold / `m` wave / small `ग.` annotation) above note. | Heavy diaphragm oscillation (Dhrupad, Taan, Mandra phrases). | Missing from keypad/model. |
| **Sustain / Rest Dash (`-` / `–`)** | Centered hyphen/en-dash (`-`) in **Swara row**. | Extends the previous swara across beats or subdivisions (e.g., `सा - - -` = 4-beat hold; `ग - म प` = half-beat sustain). | Present (`-` button). |
| **Avagraha (`ऽ`, `U+093D`)** | Devanagari Avagraha `ऽ`. | Primarily in **Lyric row** to sustain a vowel across beats (`रा ऽ म`, `आ ऽ ऽ`), and in **Tabla theka** for silent beats (Dhamar 7 & 14; Deepchandi 3, 7, 10, 14). | Present (`ऽ` button). |

#### E. Roman vs Devanagari Conventions
- **Devanagari canonical:** `सा रे ग म प ध नि` (Bhatkhande *Kramik Pustak Malika* standard). Note: Some musicians prefer short consonants (`स र ग म प ध न`) in super-dense Chaugun taans — future optional preference.
- **Roman full (default Roman mode):** `Sa Re Ga Ma Pa Dha Ni` — friendly for learners and directly maps 1:1 to Devanagari syllables. **Always display explicit Bhatkhande visual marks** (underline = Komal, vertical tick above = Tivra, dot below/above = Mandra/Taar) rather than relying solely on letter case.
- **Why NOT rely on `m`/`M` case alone?** Conflicting conventions exist in published literature (`SwarGanga`/`Tanarang`/`MusicSheets` use `m`=shuddha, `M`=tivra; other classic ASCII guides like ICMACY use `M`=shuddha, `M'`=tivra). Explicit Bhatkhande marks eliminate 100% of ambiguity.
- **Roman compact (recommended polish/toggle):** `S R G M P D N` (with explicit Bhatkhande marks!) — dramatically saves horizontal width inside 16-beat Teentaal Dugun/Chaugun cells!
- **Script toggle behavior:** Toggle MUST clearly display the **active script** (e.g., segmented `अ` | `Sa` pill, not ambiguous `"अ / A"`), and with the structured data model, switching scripts MUST **transliterate the entire rendered sheet non-destructively** (preserving every modifier, Kan, Meend, and Group!).

---

## 4. Features Discovered & Edge Cases

### Features Discovered
| # | Category | Feature | Description | Inputs | Outputs | Error Behavior | Discovered Via |
|---|---|---|---|---|---|---|---|
| 1 | Notation | 4-Row Avartan Grid | Matra #, Swara, Lyric, Taal Symbol rows per avartan with thick vibhag borders | Taal preset, user cell edits | Structured grid per section | Malformed state crashes `render()` | `index.html:66-160, 1180-1255` |
| 2 | Notation | Taal Presets | 8 built-in taals (`teentaal`, `ektaal`, `jhaptaal`, `rupak`, `dadra`, `keherwa`, `deepchandi`, `bhajani`) | Dropdown selection | Re-sized avartans with vibhag/symbol rows | Silent truncation of beats on shorter taal | `index.html:608-617, 774-789` |
| 3 | Notation | Script Toggle | Switches keypad between `SWARAS_DEVA` and `SWARAS_ROMAN` | Button click (`#btnScript`) | Updates keypad & Kan picker only | Does not convert existing notes or show active state | `index.html:400-402, 791-817` |
| 4 | Notation | Swara Modifiers | `komal`, `tivra`, `taar`, `mandra` applied to selection or queued as pending for next note | Button click / `beforeinput` / IME | Nested `<span>` wrappers inside cell | Order flips visually; duplicates on re-click; caret lost for multi-char Roman | `index.html:162-215, 900-1096` |
| 5 | Notation | Ornaments & Slurs | `swara-group`, `swara-meend`, `swara-kan`, `ऽ`, `-` | Keypad buttons / Kan picker | Inline spans or text inserted | Kan/Group/Meend inject HTML into lyric cells; single-cell only | `index.html:217-255, 819-887` |
| 6 | Structure | Sections & Avartans | Add/rename/delete sections (5 presets) and add/delete avartan lines | Button clicks, inline title input | Updated `state.sections` | Min 1 section & 1 line enforced; title edit skips undo; delete `×` hidden on touch | `index.html:495-511, 1131-1291` |
| 7 | Metadata | Composition Header | Title, Raga, Taal, Laya, Composer fields | Text inputs, Taal select | Stored in `state` + autosave | Skips undo history; missing Thaat/Aaroh/Avaroh/Pakad/Vadi/Samvadi/Scale | `index.html:459-489, 769-772` |
| 8 | Audio | Tanpura Drone | Web Audio continuous drone (`sawtooth`+`triangle`, lowpass 620Hz, ratios `[1, 1.5, 2]`) | Toggle button, `#tanpuraKey` select | Audio output + pulsing green dot | Missing `B` (246.94Hz); no Sa-Ma/Sa-Ni; 320ms stop race; gain leak; no volume | `index.html:404-423, 1458-1534` |
| 9 | Persistence | Auto-Save & History | `localStorage` autosave + 50-step JSON snapshot undo/redo | Cell blur, keypad actions, `Ctrl+Z`/`Ctrl+Y` | Saved JSON + toast badge | `Ctrl+Shift+Z` runs Undo; cell typing hijacked; overlapping timers | `index.html:621, 658-720, 1537-1545` |
| 10 | Persistence | `.swarlipi` Save / Open | Download/upload JSON composition file | File save/open dialog | `.swarlipi` download / loaded state | Weak validation; XSS on load; sync `revokeObjectURL`; bad filename sanitize | `index.html:1296-1330` |
| 11 | Export | Landscape A4 PDF | `html2pdf.js` + custom protected-row page slicer with `Page i of N` | `Export PDF` button | Multi-page A4 landscape PDF | `Math.ceil` scale bug; no white bg fill; empty `ranges` crash; clips narrow viewports | `index.html:1335-1456` |
| 12 | Docs / UX | Modals & Toast | New sheet confirm modal, Shortcuts modal, Toast banner | Header buttons | Modal overlay / transient toast | Missing ARIA dialog roles, Escape close, backdrop click; overlapping toast timers | `index.html:570-602, 725-744` |

### Edge Cases
| # | Feature | Input | Observed Behavior |
|---|---|---|---|
| 1 | Stacked Modifiers | Pending `tivra` + `taar` clicked in reverse order (`taar` then `tivra`) | CSS lines `198-201` push whichever is innermost to `-1.2em`, reversing vertical order depending on click sequence |
| 2 | Multi-char Roman Typing | Select pending `komal` + `taar`, type `R`, `e`, ` `, `G` | Caret collapsed to end of outer span (`lines 990-991`), risking `e` landing outside the inner modifier span |
| 3 | Modifier Toggle on Selection | Highlight `ग`, click `komal` twice | Wraps in `<span class="komal"><span class="komal">ग</span></span>` instead of toggling off (`lines 1078-1089`) |
| 4 | Kan/Group/Meend in Lyrics | Focus a `.cell-lyric` cell, click `Group`, `Meend`, or pick `Kan` | Inserts HTML `<span>` into lyric cell while `syncSelectedCellState` stores `el.textContent`, desyncing DOM and state (`lines 832-887, 1110`) |
| 5 | Musical Contradiction | Apply `komal` to `सा`/`प` or `komal`+`tivra` together | Accepted silently without warning; `tests/modifiers.test.html` actively asserts all 16 combinations |
| 6 | Taal Shortening | Enter 16-beat Teentaal bandish, switch Taal dropdown to Rupak (`7`) | Beats 8–16 silently deleted with no confirmation dialog or undo hint (`lines 774-789`) |
| 7 | Undo During Typing | Focus cell, type `सा रे ग`, press `Ctrl+Z` before blur | Global handler intercepts `Ctrl+Z` and discards uncommitted edit by reverting app snapshot (`lines 1537-1545`) |
| 8 | Redo on Mac/Standard Web | Press `Ctrl+Shift+Z` or `Cmd+Shift+Z` | Runs `undo()` because `!e.shiftKey` is never checked (`line 1538`) |
| 9 | Tanpura Rapid Toggle | Click Tanpura OFF, then immediately ON within `320ms` | Stale `setTimeout` stops newly created oscillators while old oscillators leak (`lines 1516-1519`) |
| 10 | Female Vocal Scale B | Open `#tanpuraKey` dropdown looking for `B` natural (246.94 Hz) | Absent (`C` through `A#` only, `lines 411-421`) |
| 11 | Dense Beat / Narrow Screen | Write 4-note Chaugun (`Sa Re Ga Ma`) in Teentaal on 390px phone or narrow print | Clips vertically at `height: 54px` and scrolls horizontally (`min-w-[660px]`), risking cut-off in `html2canvas` PDF |
| 12 | Malicious / Corrupt `.swarlipi` | Open JSON with `<img src=x onerror=alert(1)>` in `av.swaras[0]` or missing `avartans` | Executes JS via `innerHTML` and persists into `localStorage`, or crashes `render()` (`lines 1204, 1313-1319`) |
| 13 | Whitespace / Special Title | Title = `"   "` or `"Raga Yaman: Bandish/1"` | Produces `.swarlipi`/`.pdf` or invalid OS filename characters (`lines 1299, 1396`) |
| 14 | Unmetered Alaap | Musician tries to notate a free-time *Alaap* (*anibaddha*) | Forced into rigid metered taal grid (e.g., 16-beat boxes) with Sam/Khali symbols that don't exist in Alaap |

---

## 5. UX Critique From a Practicing Musician's Workflow

When I sit down to transcribe a full bandish (say, a *chhota khayal* in Yaman followed by a *taan* and *tihai*, or a *bada khayal* in Ektaal) after riyaz or during a lesson with my Guruji, here is what **actually slows me down or breaks trust** in the current app:

1. **Entering melody quickly feels clunky:** I either click 16 times on the mouse/touchscreen (and get an unwanted trailing space on every plain note) or type in a cell where `Tab` bounces me `Swara → Lyric → Swara → Lyric → invisible Delete button`. In real life, I enter the **entire Swara line first** (`ArrowRight`/`Tab` beat-to-beat), then press `ArrowDown` and enter the **entire Lyric line** second!
2. **Dense beats clip and vanish:** In a 16-beat Teentaal *taan*, one matra holds 4 notes (Chaugun) or even 8 notes (Aathgun). Fixed `height: 54px` (`cell-swara`) and `34px` (`cell-lyric`) clip tall stacked marks (`म॑ं` + Meend) and multi-syllable lyrics (`ब-ज-ा-ओ`).
3. **Meend cannot cross beats:** Almost every signature Hindustani meend crosses a matra line (`प` on beat 3 gliding to `ग` on beat 4, or `नि̣` on beat 16 arriving on Sam). Trapping Meend inside a single beat cell forces musicians to fake it with broken fragments.
4. **No line duplication / reordering:** A bandish repeats its *mukhda* and reuses rhythmic phrasing across lines. Having to retype every avartan instead of clicking **Duplicate Line**, **Move Up/Down**, or **Copy/Paste Line** wastes minutes per composition.
5. **No free-time Alaap mode:** Forcing an *anibaddha* Alaap into 16-beat Teentaal boxes with `× 2 0 3` makes it look musically wrong on paper.
6. **Tanpura lacks basic vocal needs:** No **B natural (`246.94 Hz`)** — leaving out singers whose natural pitch is B! No **Sa–Ma** (essential for Malkauns, Bageshri, Chandrakauns) or **Sa–Ni** (essential for Marwa, Puriya, Sohni)! No volume control, no keyboard toggle (`Alt+T`), and toggling quickly breaks the audio.
7. **Script toggle doesn't translate the sheet:** Musicians frequently write in Devanagari for themselves and toggle to Roman to share with an international student — right now toggling `"अ / A"` leaves the sheet untouched and doesn't even show which mode is active.
8. **Missing critical metadata:** Teachers and examiners expect **Thaat, Aaroh, Avaroh, Pakad, Vadi/Samvadi, Samay (time of day), Scale/Sa (e.g., `C#`), Form/Genre (Khayal/Dhrupad/Thumri/Tarana/Gat), and BPM/Laya** right on the sheet.
9. **Printing for a music stand:** Stage/riyaz printouts need **guaranteed white background**, **zero clipped arcs/dots**, **crisp high-contrast Sam (`×`) vs Khali (`0`)**, a clean **Raga/Taal/Laya/Scale header**, **no orphaned section headings**, **working browser Print (`Ctrl+P`) with page numbers** as well as Export PDF, and an optional **notation key legend** at the bottom of page 1.
10. **Fear of data loss:** One accidental click on a shorter Taal silently deletes half a bandish. One `Ctrl+Z` while typing wipes the whole cell edit. One bad `.swarlipi` file crashes the app and poisons `localStorage`.

---

## 6. Prioritized Feature & UX Specification

### Tier 1 — Must-Have (Core Production v1)
1. **Semantic Structured Data Model (`schemaVersion`) + Zero-XSS Rendering:**
   - Replace raw `innerHTML` storage in `av.swaras[]` with a clean, validated, versioned JSON schema of structured note tokens (base swara `S/R/G/M/P/D/N`, alteration `shuddha|komal|tivra`, octave `ati-mandra|mandra|madhya|taar|ati-taar`, ornaments `kan`, `khatka`, `andolan`, `gamak`, `sustain`, `avagraha`, span links for `group` and `meend`).
   - Strict schema validation & friendly error reporting on `.swarlipi` open and `localStorage` load (with automatic migration path for legacy v1/v3 `.swarlipi` HTML files if desired, sanitizing via allowlist DOMParser).
   - Never inject raw untrusted HTML into `innerHTML`. Sanitize `paste` events in editable cells.
2. **All Critical & High-Severity Bug Fixes (`ORIGINAL_REQUEST.md`):**
   - Caret-safe multi-modifier typing (including multi-char Roman `Re`/`Ga`/`Ma`/`Dha`/`Ni` and IME Devanagari composition with synchronous `compositionend` handling).
   - Toggle-off modifier behavior on selection (no duplicate nested spans) + clear `typingModifierSpan` on `selectionchange`/`render()`.
   - Guard `insertKanNote`, `applyNotationWrap`, and `applyModifier` to `selectedCell.field === 'swaras' && selectedCell.el.isConnected` and full range containment (`startContainer` + `endContainer`).
   - Undo/Redo correctness: `Ctrl+Shift+Z` / `Cmd+Shift+Z` → Redo; native keystroke undo while editing inside a cell/input; debounced history push for metadata (`title`, `raga`, `laya`, `composer`, `taal`) and section titles.
   - Tanpura fixes: add **`B` (`246.94 Hz`)**, eliminate `320ms` stop race (per-instance oscillator/gain refs + cancel/cleanup), disconnect `tanpuraGain`.
   - Taal-switch truncation safety: modal warning showing affected line/beat count with **Cancel**, **Truncate (Undoable)**, and optional **Reflow to New Taal**.
   - PDF & file download fixes: remove `Math.ceil` scale rounding, fill white canvas background before JPEG, handle empty `ranges`, delay `URL.revokeObjectURL`, sanitize filenames properly (preserving Devanagari letters while stripping `/\:*?"<>|` and handling whitespace-only titles), eliminate narrow-viewport clipping during capture.
   - Timer cleanup in `showToast` and `saveAutoSave`.
   - Accessibility: `<html lang="en">` (with `lang="hi"` on Devanagari inputs/cells), `role="dialog"` + `aria-modal="true"` + `Escape` + backdrop close on modals, `<label for>`, `aria-label` on icon-only buttons, `role="textbox"` + beat-specific `aria-label`s, always-visible/focus-visible touch-friendly row delete button.
3. **Authentic Bhatkhande Notation & Standard Taal Fixes:**
   - **Rupak markers:** Default to `{ 0: '×/0', 3: '2', 5: '3' }` (with tooltip/legend explaining Bhatkhande Sam+Khali coincidence and NCERT `0/1/2` equivalence).
   - **Sam & Khali consistency:** Typographic **`×`** (`U+00D7`) for Sam, **ASCII `0`** for Khali everywhere (UI, `TAALS`, `README.md`, PDF). Update `README.md:13` and remove stale `swarlipi_editor.html` reference (`README.md:30`).
   - **Canonical stacked modifier vertical ordering** (click-order invariant!): Tivra inner → Taar outer; Komal inner → Mandra outer; Group arc below everything; Meend arc above everything.
   - **Musical validity rules:** Mutual exclusivity (`komal` ↔ `tivra`, `mandra` ↔ `taar`), plus gentle non-blocking warning if `komal` is applied to `Sa`/`Pa`/`Ma` or `tivra` to non-`Ma`.
   - **Improved glyph metrics:** Crisp CSS vertical tick for Tivra (replacing tall `।`), crisp sized circular dots for Mandra/Taar (replacing heavy `•`), dynamic `min-height` on `.cell-swara` and `.cell-lyric` so stacked marks and dense beats never clip.
4. **Reliable Print & PDF Export:**
   - Clean A4 Landscape layout, white background, safe 10–12mm margins, intact arcs/dots, Raga/Taal/Laya header, page numbers (`Page i of N`) in **both** Export PDF and `@media print`, zero orphaned section headings.
5. **Pin Dependencies / Offline Resilience:**
   - Pin Tailwind (or compile static CSS) and `html2pdf.js` with SRI hashes (or bundle locally) so production app doesn't break on CDN drift or offline riyaz sessions.

### Tier 2 — High-Value Polish (Still Clean for v1)
1. **Expanded Standard Taals:** All 14 taals from §3.1 (`teentaal`, `ektaal`, `jhaptaal`, `rupak`, `dadra`, `keherwa`, `dhamar`, `chautaal`, `ada_chautaal`, `deepchandi`, `tilwada`, `sultaal`, `bhajani`, `jhoomra`) with optional **Theka Bols reference row** toggle!
2. **Rich Tanpura Drone:** Tuning selector (**`Sa–Pa`**, **`Sa–Ma`**, **`Sa–Ni`** using pure just-intonation lower string ratios `3/4`, `2/3`, `15/16` + Madhya `Sa` + Mandra `Sa`), **volume slider**, optional **Kali/Safed labels** (e.g., `C# / Kali 1`), `Alt+T` keyboard toggle, `aria-pressed` state, and subtle warm filtering/pluck feel.
3. **Ergonomic Bandish Writing Workflow:**
   - **Row-locked Arrow/Tab navigation:** `ArrowLeft`/`ArrowRight` moves beat-to-beat within the same row (Swara OR Lyric!); `ArrowUp`/`ArrowDown` hops cleanly between Swara ↔ Lyric rows of the same beat; `Tab` moves cleanly between beats (not trapping on delete icons!).
   - **Expanded Section Presets:** `स्थायी (Sthayi)`, `अंतरा (Antara)`, `संचारी (Sanchari)`, `आभोग (Abhog)`, `मुखड़ा (Mukhda)`, `आलाप (Alaap)`, `तान (Taan)`, `तोड़ा (Toda)`, `तिहाई (Tihai)`, `पलटा / अलंकार (Alankar)`.
   - **Line Actions:** Duplicate line, Insert line above/below, Move line up/down, Copy/Paste avartan.
   - **Live Script Toggle Indicator & Transliteration:** Segmented `अ (Deva)` | `Sa (Roman)` | `S (Compact)` control that non-destructively re-renders all notes (powered by the structured token model!).
   - **Expanded Ornaments on Keypad:** Add **Khatka `( )`**, **Andolan `~`**, **Gamak `≈`**, **Modifier-aware Kan picker** (with leading/trailing toggle), and **hyphenation/Avagraha hint** for lyrics.
   - **No spurious trailing space** when clicking keypad Swara buttons into a cell; clean spacing token rendering between notes inside a single beat.
4. **Expanded Optional Metadata Strip (Collapsible for clean look):** Thaat, Aaroh, Avaroh, Pakad, Vadi/Samvadi, Samay, Scale/Sa (`सा = C#`), Form (Khayal/Dhrupad/Thumri/Tarana/Gat/Bhajan), Tempo BPM.
5. **Cross-Beat Meend & Responsive Wrapping:**
   - SVG arc overlay for **Meend** spanning across 2+ beats (and clean visual wrap when a line wraps across rows).
   - Optional **16-beat split view (`8 + 8` two-row layout)** for narrow/mobile viewports or dense *taan* notation.
   - Optional compact **Notation Legend** footer toggle for PDF/print handouts.
6. **Free-Time / Unmetered Section (`आलाप / Anibaddha`):** Ability to write flowing phrase lines without forced taal beat grids or Sam/Khali symbols.
7. **Quick Keyboard Entry Shortcuts:** Optional "Fast Swara Typing Mode" (e.g., `s r g m p d n`, `Shift` or key chord for modifiers, `Alt+T` Tanpura, `Ctrl+P` Print, `Ctrl+S` Save `.swarlipi`) with accurate, updated Shortcuts modal.

### Tier 3 — Future Extension Hooks (Do NOT Build Yet — Ensure Architecture Supports)
Design the v1 **core state schema, notation AST, renderer interface, and storage/export layer** with clean module boundaries so these plug in later without rewriting the app:
1. **Composition Playback / Swara Synthesizer** (Web Audio tabla + harmonium/bansuri/voice synth synced to BPM & taal cycle; needs structured pitch + octave + beat duration + ornament tags).
2. **MIDI / MusicXML Export** (maps structured token AST + `Sa` reference frequency + BPM to events).
3. **Alternate Notation System Adapters** (e.g., **Vishnu Digambar Paluskar** notation, Western Staff notation, Ali Akbar College notation, Tagore *Akarmatrik* — pure renderer plugins consuming the same notation AST!).
4. **Transposition & Shruti Offset** (transpose pitch center `Sa = C# → D#`, or A4=440Hz ↔ 432Hz).
5. **Raga / Scale Helper & Phrase Validator** (flag out-of-raga *varjya*/*vivadi* swaras against a JSON raga library of 10 Thaats & common ragas).
6. **Custom Taal Builder** (user-defined matra count, vibhags, tali/khali symbols, custom theka bols saved inside `.swarlipi`).
7. **Collaborative Sharing, Cloud Library & Embeddable Read-Only View** (URL hash/compressed share link, multi-composition repertoire library, teacher-student annotations).
8. **Devanagari Numerals & NCERT Rupak (`0/1/2`) Display Preference** (pure view-layer locale/convention options).
9. **Modular Multi-File Architecture** (clean separation: `model/schema`, `model/taals`, `model/history`, `ui/grid`, `ui/keypad`, `audio/tanpura`, `io/file`, `io/pdf`, `render/bhatkhande` — bundled cleanly for GitHub Pages with zero runtime fragility).

---

## 7. Three Realistic Sample Compositions (Acceptance Test Scripts)

These 3 scripts use **authentic Hindustani classical grammar** and verified beat counts so an engineer or QA tester can type them directly into the finished app to verify real-world usability, visual rendering, modifiers, script conversion, safety guards, and PDF export.

### Test Script 1 — Raga Yaman (कल्याण थाट) in Teentaal (16 Matras)
*Note on Musicology:* Pure Raga Yaman uses **only Shuddha notes + Tivra Ma (`म॑`)** — **no Komal notes**. This script tests: **Tivra `म॑`, Mandra (`नि़`, `ध़`), Taar (`सां`, `रें`, `गं`), stacked Tivra+Taar (`म॑ं`), Kan, Meend, Dugun/Chaugun Groups (`◡`), Sustain (`-`), Avagraha (`ऽ`), Lyrics alignment, and Landscape A4 PDF export.**

- **Metadata:** Title: `राग यमन — छोटा ख्याल (सैंपल)` | Raga: `Yaman (कल्याण थाट)` | Taal: `Teentaal (16 Matras: 4+4+4+4, × 2 0 3)` | Laya: `मध्य लय (Madhya, 120 BPM)` | Scale: `Sa = C#` | Aaroh: `नि़ रे ग म॑ ध नि सां` | Avaroh: `सां नि ध प म॑ ग रे सा`
- **Tanpura check:** Turn Tanpura ON → Set Scale to **`C#`** → Tuning **`Sa–Pa`**.
- **Section 1 — `स्थायी (Sthayi)` (Line 1, 16 beats — starts on Beat 9 Khali `0`, Sam `×` lands on `प` / `ग`):**

| Beat | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Swara** | `प` | `-` | `म॑` | `ग` | `रे` | `ग` | `म॑` | `प` | `नि़` | `रे` | `ग` | `-` | `ग` | `रे` | `ग` | `रे` |
| **Lyric** | `सा` | `ऽ` | `रे` | `ग` | `म` | `प` | `ध` | `नि` | `ए` | `ऽ` | `री` | `ऽ` | `आ` | `ऽ` | `ली` | `ऽ` |
| **Taal** | `×` | | | | `2` | | | | `0` | | | | `3` | | | |

- **Section 1 — `स्थायी (Sthayi)` (Line 2, ornaments & dense beat test):**
  - Beat 1 (`×`): `सा` with leading Kan `नि़` → `ⁿⁱ̣सा`, Lyric: `पि`
  - Beat 2: **Group (`◡`)** Dugun: `नि़ रे`, Lyric: `या`
  - Beat 3: **Meend (`⌒`)** across Beat 3–4 if cross-beat enabled (else inside Beat 3): `ग म॑` → `प`, Lyric: `बि-`
  - Beat 4: `म॑ ग` (Group `◡`), Lyric: `ना`
  - Beats 5–8 (`2`): `रे` | `सा` | `नि़` (Mandra dot!) | `ध़` (Mandra dot!) — Lyric: `स` | `खि` | `मो` | `हे`
  - Beats 9–12 (`0`): **Chaugun Group (`◡`)** on Beat 9: `नि़ रे ग म॑` | `प` | `म॑` | `ग` — Lyric: `ज` | `ग` | `स` | `ब`
  - Beats 13–16 (`3`): `रे` | `ग` | `रे` | `सा` — Lyric: `सू` | `ऽ` | `ना` | `ऽ`
- **Section 2 — `अंतरा (Antara)` (Taar & Stacked Tivra+Taar check):**
  - Beats 1–4 (`×`): `प` | `ध` | `सां` (Taar dot) | `सां` (Taar dot) — Lyric: `त` | `ब` | `सु` | `नि`
  - Beats 5–8 (`2`): `रें` (Taar) | `सां` (Taar) | `नि` | `ध` — Lyric: `पा` | `ऽ` | `ई` | `ऽ`
  - Beats 9–12 (`0`): `म॑` | `ध` | `नि` | `सां` — Lyric: `गु` | `न` | `गा` | `ऽ`
  - Beat 13 (`3`): **`म॑ं` (Tivra + Taar stacked!)** — **Test clicking `Taar` THEN `Tivra`, and separately `Tivra` THEN `Taar` on Beat 14: verify vertical order is IDENTICAL (Tivra stroke inner, Taar dot outer)!**
  - Beats 14–16: `गं` (Taar) | `रें` (Taar) | `सां` (Taar)
- **Pass Criteria:** No clipping on Chaugun Beat 9 or stacked `म॑ं` Beat 13–14; exact `× | 2 | 0 | 3` row; PDF exports cleanly on 1 Landscape A4 page with white background, `Page 1 of 1`, and intact arcs/dots.

---

### Test Script 2 — Raga Bhairavi (भैरवी थाट) in Rupak Taal (7 Matras)
*This script tests: **Rupak `×/0 | 2 | 3` authentic Bhatkhande markers**, **all 4 Komal swaras (`रे॒ ग॒ ध॒ नि॒`)**, **stacked Komal + Mandra (`ध़॒ नि़॒`)**, **female vocal scale `B` (`246.94 Hz`) with `Sa–Pa`**, **Andolan/Khatka**, and **Lyrics hyphenation**.*

- **Metadata:** Title: `राग भैरवी — रूपक बंदिश` | Raga: `Bhairavi (भैरवी थाट)` | Taal: `Rupak (7 Matras: 3+2+2, ×/0 2 3)` | Laya: `विलंबित-मध्य (84 BPM)` | Scale: `Sa = B`
- **Tanpura check:** Turn Tanpura ON → Select **`B` (`246.94 Hz`)** (must exist and play cleanly!). Toggle OFF then ON within `100ms` → verify NO stuck/doubled audio!
- **Section 1 — `स्थायी (Sthayi)` (2 avartans × 7 beats):**

| Beat | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
|---|---|---|---|---|---|---|---|
| **Taal** | **`×/0`** | | | **`2`** | | **`3`** | |
| **Line 1 Swara** | `ग॒` | `म` | `ध॒` | `प` | `म` | `ग॒` | `रे॒` |
| **Line 1 Lyric** | `मो` | `रे` | `म-` | `न` | `ला` | `ऽ` | `गो` |
| **Line 2 Swara** | `सा` | `नि़॒` *(Komal+Mandra)* | `ध़॒` *(Komal+Mandra)* | `नि़॒` *(Komal+Mandra)* | `सा` | `रे॒` (◡) `ग॒` | `सा` |
| **Line 2 Lyric** | `सा` | `सु` | `र` | `की` | `ध` | `र-` | `ती` |

- **Pass Criteria:**
  1. Beat 1 clearly shows **`×/0`** (Sam + Khali), Beat 4 shows **`2`**, Beat 6 shows **`3`** (NOT `0 / 1 / 2`).
  2. On Line 2 Beat 2 (`नि़॒`), test clicking `Mandra` then `Komal`, and on Beat 3 (`ध़॒`) click `Komal` then `Mandra`: **both render Komal underline inner (closer to letter), Mandra dot outer (below underline)**.
  3. Re-clicking `Komal` on selected `ग॒` toggles it **off** (no duplicate span).
  4. Attempt to apply `Komal` to `म` or `सा` → gentle non-blocking Hindustani rule toast appears.

---

### Test Script 3 — Raga Bhairav (भैरव थाट) in Ektaal (12 Matras) + Multi-Char Roman & Safety Stress Test
*This script tests: **Ektaal (12 beats: `2×6`, `× 0 2 0 3 4`)**, **rapid multi-character Roman typing (`Re`, `Ga`, `Dha`, `Ni`) with stacked modifiers**, **live Devanagari ↔ Roman toggling**, **metadata/section undo-redo (`Ctrl+Z` / `Ctrl+Shift+Z`)**, **taal-switch truncation warning**, **touch/keyboard row delete**, and **`.swarlipi` save/reopen round-trip**.*

- **Metadata:** Title: `Raga Bhairav — Ektaal Bandish: Morning/1` *(tests OS-invalid `: /` filename sanitization!)* | Raga: `Bhairav (भैरव थाट)` | Taal: `Ektaal (12 Matras: 2+2+2+2+2+2, × 0 2 0 3 4)` | Laya: `विलंबित / मध्य`
- **Action 1 — Multi-Char Roman Typing:** Switch active script to **Roman (`Sa Re Ga Ma Pa Dha Ni`)**.
  - Focus Beat 2 (Swara), click **`Komal`** + **`Mandra`**, type `R`, `e`, ` `, `G`, `a` on physical keyboard → verify **`Re`** receives *both* Komal underline (inner) and Mandra dot (outer), while `Ga` stays plain Shuddha outside the modifier!
  - Enter full Ektaal Line 1 in Roman (12 beats):

| Beat | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **Taal** | `×` | | `0` | | `2` | | `0` | | `3` | | `4` | |
| **Swara** | `Sa` | `Re`*(k)* | `Ga` | `Ma` | `Pa` | `Dha`*(k)* | `Pa` | `Ma` | `Ga` | `Re`*(k,~)* | `Sa` | `-` |
| **Lyric** | `Ja` | `go` | `Mo` | `ha` | `na` | `Pya` | `ऽ` | `re` | `Sa` | `be` | `ra` | `ऽ` |

  *(Notation key: `(k)` = Komal underline; `(~)` = Andolan wave; optional stress-test Line 2 in **Raga Puriya Dhanashri** — `Ni(mandra) Re(k) Ga Ma(t) Pa Dha(k) Pa Ma(t) Ga Re(k) Sa Ma(t+taar)` — to authentically verify **Komal + Tivra + Tivra-Taar** in a single genuine Hindustani raga!)*
- **Action 2 — Script Toggle:** Toggle Roman → Devanagari → verify grid transliterates to `सा रे॒ ग म प ध॒ प म ग रे॒ सा -` with every Komal/Andolan/Mandra/Tivra mark intact!
- **Action 3 — Section & Undo/Redo Workflow:**
  1. Add section **`मुखड़ा (Mukhda)`** and **`तान् / तोड़ा (Taan / Toda)`**; rename a section title.
  2. Type inside a Swara cell and press **`Ctrl+Z`** *while still focused*: verify only the last keystroke undoes (does NOT wipe unrelated prior edits!).
  3. Blur cell, press **`Ctrl+Z`** twice, then **`Ctrl+Shift+Z`** (and `Ctrl+Y`): verify section/title/metadata edits participate cleanly in undo/redo!
- **Action 4 — Taal-Switch Safety:** Change Taal dropdown from `Ektaal (12)` to `Rupak (7)` → verify a **confirmation warning** appears naming the affected beats (`8–12`). Click **Cancel** → verify all 12 beats remain intact!
- **Action 5 — Save / Reopen & PDF Export:**
  - Click **Save** → filename strips `:` and `/` cleanly (e.g., `Raga_Bhairav_Ektaal_Bandish_Morning_1.swarlipi`).
  - Reload / **Open** the saved file → all sections, notes, modifiers, lyrics, metadata, and active script restore identically.
  - Try opening a malformed JSON file → clean error toast, **existing composition untouched**!
  - Click **Export PDF** → landscape A4 downloads cleanly with white background, proper margins, and `Page 1 of N`.

---

## 8. Caveats

- I operated strictly read-only (`index.html`, `README.md`, `tests/*`, `ORIGINAL_REQUEST.md`). I did **not** run a live browser to visually screenshot CSS clipping, though I verified the exact CSS declarations and DOM code causing each issue directly in `index.html`.
- `node --test tests/pdf-pagination.test.js` was noted in `ORIGINAL_REQUEST.md` as passing (`3/3`); I did not re-run it because no code was modified.
- For **Bhajani**, **Rupak**, and **Deepchandi** thekas, minor gharana/textbook bol variations exist (e.g., *Sangeet Visharad* vs *Kramik Pustak Malika* vs *Tal Prakash*). The vibhag divisions and tali/khali markers in §3.1 are authoritative; theka bols are standard representative forms.
- **Ati-Mandra / Ati-Taar** double-dots are documented as optional polish; most student compositions stay within Mandra–Madhya–Taar, though instrumentalists (sitar, bansuri, violin) and khayal *taans* regularly touch Ati-Mandra `प̣̣` or Ati-Taar `सांं` / `गंं`.
- Historical **Rupak** note: Bhatkhande's *Kramik Pustak Malika* Part 5 (1956 print) even contains one variant theka with `×` and bass on beat 1 (`Dhin Dha TraKa`), though the universal modern Hindustani theka is `Tin Tin Na | Dhin Na | Dhin Na` with Khali coinciding on Sam (`×/0`).

---

## 9. Conclusion

Swarlipi Studio already captures the *right visual spirit* of a classical Bhatkhande bandish sheet (warm parchment aesthetic, clean 4-row avartan grid with borderless Swara-Lyric pairing, Landscape A4 PDF ambition, built-in Tanpura). However, to become a **trustworthy, scalable, production-grade web app for real Hindustani musicians**, it needs:

1. **A semantic, versioned token data model** replacing raw `innerHTML` (eliminates XSS, fixes script switching, unlocks all future notation/audio/export extensions).
2. **Authoritative Bhatkhande correctness:** Rupak **`×/0 | 2 | 3`**, typographic **`×`** Sam + **ASCII `0`** Khali everywhere, **click-order-invariant stacked modifier grammar**, and **musical mutual-exclusivity rules**.
3. **Complete bug fixes & safety rails:** Caret/modifier/IME fixes, proper Undo/Redo (`Ctrl+Shift+Z` + cell-safe + metadata history), Tanpura `B` (`246.94 Hz`) + `Sa–Pa/Sa–Ma/Sa–Ni` + race fix, Taal-switch truncation confirmation, strict `.swarlipi` validation, clean print/PDF export, and full accessibility/touch support.
4. **Musician-centric writing ergonomics:** All 14 standard taals (optional theka row), arrow-key row navigation, dynamic non-clipping cell heights, cross-beat Meend arcs, expanded section presets (plus unmetered Alaap), line duplicate/move actions, and clean Raga/Scale metadata.

---

## 10. Verification Method

To independently verify every claim in this report:

1. **Code observations:** Inspect `/home/antigravity/Adityatandp/Swarlipi-Studio/index.html` at cited line ranges (`110-140`, `162-255`, `400-423`, `459-511`, `608-617`, `769-817`, `832-1113`, `1143-1291`, `1296-1456`, `1458-1545`), `README.md` (`13, 30`), and `tests/modifiers.test.html` (`61-107`).
2. **Existing tests:** Run `node --test tests/pdf-pagination.test.js` in `/home/antigravity/Adityatandp/Swarlipi-Studio` (baseline `3/3`).
3. **Acceptance verification of finished app:** Execute **Test Scripts 1, 2, and 3** from Section 7 end-to-end in desktop Chrome/Safari/Firefox + a mobile-width viewport (~390px), verifying every modifier order permutation, Tanpura scale `B` + rapid toggle, Taal-switch warning, Undo/Redo, `.swarlipi` round-trip, malformed-file rejection, and Landscape A4 PDF output.
4. **Invalidation conditions:** Any change to the target notation standard (e.g., adopting Paluskar or NCERT `0/1/2` as default instead of Bhatkhande `×/0, 2, 3`) or adding a new taal/modifier outside §3 requires updating the corresponding specification table and acceptance script.

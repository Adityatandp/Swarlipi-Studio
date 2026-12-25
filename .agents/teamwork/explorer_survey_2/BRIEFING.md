# BRIEFING — 2026-12-25T13:14:30Z

## Mission
Inspect the dev/runtime environment, existing repo dependencies/CDNs, and design a clean, scalable, production-ready architecture & milestone decomposition for Swarlipi-Studio.

## 🔒 My Identity
- Archetype: Explorer (Teamwork read-only investigator)
- Roles: Environment, Tooling & Scalable Architecture Analyst
- Working directory: /home/antigravity/Adityatandp/Swarlipi-Studio
- State folder: /home/antigravity/Adityatandp/Swarlipi-Studio/.agents/teamwork/explorer_survey_2
- Original parent: 6827f92f20e985f6dbc16cd25242c164
- Milestone: Initial Survey & Architecture Design

## 🔒 Key Constraints
- Read-only investigation — do NOT modify any source code, install packages, or write files outside state folder
- Maintain `progress.md` with `Last visited:` timestamps
- Produce structured 5-component `handoff.md` in state folder and notify parent via `send_message`

## Current Parent
- Conversation ID: 6827f92f20e985f6dbc16cd25242c164
- Updated: 2026-12-25T13:13:12Z

## Investigation State
- **Explored paths**:
  - `.agents/teamwork/ORIGINAL_REQUEST.md`
  - `index.html` (1554 lines, 63.3 KB)
  - `README.md` (41 lines)
  - `tests/pdf-pagination.test.js` (54 lines — 3/3 pass via `node --test`)
  - `tests/modifiers.test.html` (172 lines — browser iframe harness, no CLI runner)
  - Git history (`cec8cf2`..`9ecc652`, 8 commits on `main`, origin `github.com/Adityatandp/Swarlipi-Studio`)
  - Environment: Node v22.23.5, npm 12.2.2, pnpm 12.21.0, yarn 1.22.22, Python 3.12.16, git 2.56.1, Chrome 158.0.8127.36, Playwright 1.65.2 (`PLAYWRIGHT_BROWSERS_PATH=/opt/ms-playwright`), npm registry reachable (HTTP 200)
- **Key findings**:
  - `index.html` depends on unpinned external CDNs: Tailwind Play CDN (`cdn.tailwindcss.com`), `html2pdf.js@0.10.1` (cdnjs), Google Fonts (`Inter`, `Noto Sans Devanagari`), inline `data:` manifest without icons/SW.
  - Local VM does NOT have `Noto Sans Devanagari` installed (only FreeSans/FreeSerif/FreeMono + Noto CJK) — self-hosting `@fontsource/inter` + `@fontsource/noto-sans-devanagari` solves offline PWA + consistent Devanagari rendering across Linux CI & all OSes.
  - Vanilla CSS already powers notation rendering (317 lines in `index.html:57-374`).
  - Existing tests are brittle (`vm` exact-indent slicing in `pdf-pagination.test.js`; `eval` + `onclick` selectors in `modifiers.test.html`).
  - No `.github/` workflows currently exist; GitHub Pages currently deploys from `main` root.
- **Unexplored areas**:
  - Exact latest npm package versions (awaiting background task-22)

## Key Decisions Made
- Recommend **Vanilla TypeScript + Vite** over React/Preact for IME/contentEditable/caret fidelity, tiny bundle, and zero VDOM fighting.
- Recommend **v2 Structured Swara AST** + strict DOM-safe inert `DOMParser` allowlist v1 HTML-to-AST importer (zero `innerHTML`, zero XSS).
- Recommend **Plugin / Registry Architecture** (`Symbol`, `Taal`, `Command`, `Exporter/Importer`, `Audio`, `StorageAdapter`, `UIExtension`, `SchemaMigration`).
- Recommend **dual PDF strategy**: native `@media print` vector PDF + lazy-loaded `html2canvas-pro` + `jspdf` client-side PDF with fixed geometry & white JPEG background.
- Recommend **Vitest + jsdom** for unit/DOM/migration tests and **Playwright** (reusing pre-installed `/opt/ms-playwright` Chromium) for E2E/IME/visual/PDF checks.

## Artifact Index
- `/home/antigravity/Adityatandp/Swarlipi-Studio/.agents/teamwork/explorer_survey_2/DISPATCH.md` — dispatch log
- `/home/antigravity/Adityatandp/Swarlipi-Studio/.agents/teamwork/explorer_survey_2/BRIEFING.md` — working memory
- `/home/antigravity/Adityatandp/Swarlipi-Studio/.agents/teamwork/explorer_survey_2/progress.md` — liveness heartbeat
- `/home/antigravity/Adityatandp/Swarlipi-Studio/.agents/teamwork/explorer_survey_2/handoff.md` — final report (pending)

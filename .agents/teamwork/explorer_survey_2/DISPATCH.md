## 2026-12-25T13:13:12Z

You are Explorer 2 (Environment, Tooling & Scalable Architecture) for the Swarlipi-Studio project.

Mandatory first step: Read `/home/antigravity/Adityatandp/Swarlipi-Studio/.agents/teamwork/ORIGINAL_REQUEST.md` verbatim before anything else.

Working directory: /home/antigravity/Adityatandp/Swarlipi-Studio
Your state folder: /home/antigravity/Adityatandp/Swarlipi-Studio/.agents/teamwork/explorer_survey_2

Scope: Read-only investigation. Do NOT modify any source code, install packages, or write files outside your state folder.
Maintain `/home/antigravity/Adityatandp/Swarlipi-Studio/.agents/teamwork/explorer_survey_2/progress.md` with `Last visited:` timestamps.

Tasks:
1. Inspect the development & runtime environment: Node.js version, npm/pnpm/yarn, Python, git, available browsers/Playwright/Chromium binaries (check paths & npm globals), and whether npm registry / internet is reachable (check gently with a quick command or dry check if appropriate, without installing anything).
2. Read `index.html` and `tests/*` enough to understand dependencies, build requirements, and how external CDNs (`tailwindcss`, `html2pdf.js`, Google Fonts, etc.) are currently used.
3. Design a clean, scalable, production-ready architecture proposal for Swarlipi-Studio that directly fulfills:
   - "if required redesign the project"
   - "scalable in future with new different features (not decide yet)"
   - "fix all the bugs"
   - "production web app for writing the notation"
   - Vanilla CSS design system (avoiding Tailwind Play CDN / unpinned CDNs)
   - Zero raw HTML injection: propose a **structured AST / typed notation data model** for Swara tokens (notes, modifiers, kan/grace notes, groups, meend, ornaments, lyrics) with a backward-compatible v1 `.swarlipi` HTML-to-AST migration importer (strictly DOM-safe, sanitized allowlist parser without executing scripts!).
   - Clean extensible **Plugin / Registry Architecture** (e.g., Notation Symbol/Ornament Registry, Taal Registry, Command/Action Registry, Exporter Registry, Panel/Tool Extension Hooks, Audio Instrument/Drone Registry, Storage Adapter Interface, Versioned Document Schema & Migrations) so future undecided features (audio playback/MIDI, collaborative sync, tala/theka generator, MusicXML/SVG/PNG export, themes, custom taals, transposition, etc.) can be added cleanly as isolated modules without rewriting core.
   - Recommend stack: compare Vanilla TypeScript + Vite vs React/Preact + Vite, picking the cleanest, lowest-bloat, highest-maintainability choice suitable for a rich contentEditable/keyboard-driven notation studio, with exact package dependencies, build scripts, and test stack (Vitest + jsdom/happy-dom + Playwright if available or headless browser alternative).
   - Address PDF export reliably (native `@media print` vector PDF + clean client-side PDF generation without clipped canvases or unpinned CDNs), PWA (real manifest, local SVG/PNG icons, offline-capable service worker via Vite or manual SW), and accessibility.
4. Provide a concrete suggested **Code Layout** (`src/...`, `tests/...`, `public/...`) and **Milestone decomposition** (3–6 module-boundary milestones) with interface contracts.

Output: Write a structured architecture & tooling report to `/home/antigravity/Adityatandp/Swarlipi-Studio/.agents/teamwork/explorer_survey_2/handoff.md` and send a concise summary message back to the orchestrator with the file path.

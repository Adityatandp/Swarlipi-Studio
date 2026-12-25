# BRIEFING — 2026-12-25T13:15:30Z

## Mission
Domain specification mining and real-world UX review of Swarlipi-Studio from the perspective of an expert Hindustani classical musician and Bhatkhande notation scholar.

## 🔒 My Identity
- Archetype: Specification Miner (Domain Expert & User Representative)
- Roles: Hindustani classical musician, vocalist/instrumentalist, composer, Bhatkhande notation scholar
- Working directory: /home/antigravity/Adityatandp/Swarlipi-Studio
- State folder: /home/antigravity/Adityatandp/Swarlipi-Studio/.agents/teamwork/spec_miner_musician_1
- Original parent: 6827f92f20e985f6dbc16cd25242c164
- Milestone: Domain spec & UX discovery

## 🔒 Key Constraints
- Read-only domain specification & UX review. Do NOT modify any source code or files outside state folder.
- Mandatory first step: read ORIGINAL_REQUEST.md verbatim.
- Maintain progress.md with `Last visited:` timestamps.
- Output comprehensive report to handoff.md in state folder and send concise summary to parent.

## Current Parent
- Conversation ID: 6827f92f20e985f6dbc16cd25242c164
- Updated: 2026-12-25T13:13:12Z

## Task Summary
- **What to produce**: Authoritative Bhatkhande notation specification, open question resolutions, UX critique of current app, prioritized feature/UX spec (v1 Must-have, Polish, Future hooks), and 3 realistic sample compositions (acceptance test scripts).
- **Success criteria**: Thorough, authoritative, grounded in `index.html`, `README.md`, and `ORIGINAL_REQUEST.md`, with exact Unicode/musicology verification.
- **Interface contracts**: `/home/antigravity/Adityatandp/Swarlipi-Studio/.agents/teamwork/ORIGINAL_REQUEST.md`
- **Code layout**: Read-only repo at `/home/antigravity/Adityatandp/Swarlipi-Studio`

## Key Decisions Made
- Rupak default marker recommendation: `×/0 | 2 | 3` (authentic Bhatkhande Sam+Khali coincidence with Tali 2 & 3 on beats 4 & 6; `0 | 2 | 3` acceptable single-glyph variant; `0 | 1 | 2` documented only as NCERT school-text alternative).
- Khali symbol: ASCII `0` consistently across UI, data, README, and PDF (never mix ASCII numerals with Devanagari `०`).
- Canonical stacked modifier vertical ordering invariant to click order: Above base (bottom→top): Tivra stroke → Taar dot(s) → Meend arc; Below base (top→bottom): Komal bar → Mandra dot(s) → Matra group arc.
- Structured semantic AST/token model replaces raw HTML strings in `state.sections[].avartans[].swaras[]` to eliminate XSS and unlock future script conversion, transposition, playback, and Paluskar/Staff adapters.
- Tanpura drone must add B (`246.94 Hz`), just-intonation tuning selector (Sa-Pa / Sa-Ma / Sa-Ni with lower string ratios), volume control, and fix stop race/gain leak.
- 3 musically authentic acceptance test compositions: Raga Yaman (Teentaal, noting no Komal in pure Yaman), Raga Bhairavi (Rupak `×/0 | 2 | 3`), and Raga Bhairav (Ektaal, plus explicit Tivra+Taar & Puriya Dhanashri/multi-modifier stress checks).

## Artifact Index
- `/home/antigravity/Adityatandp/Swarlipi-Studio/.agents/teamwork/spec_miner_musician_1/DISPATCH.md` — dispatch log
- `/home/antigravity/Adityatandp/Swarlipi-Studio/.agents/teamwork/spec_miner_musician_1/progress.md` — liveness heartbeat
- `/home/antigravity/Adityatandp/Swarlipi-Studio/.agents/teamwork/spec_miner_musician_1/handoff.md` — final comprehensive domain spec & UX report

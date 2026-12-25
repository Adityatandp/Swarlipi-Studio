# Swarlipi Studio

A lightweight, browser-based editor for writing, formatting, practicing, and exporting **Hindustani Classical (Bhatkhande-style) musical notations** in Devanagari and Roman scripts.

Designed to work cleanly across **Windows, macOS, and mobile browsers** with zero installation required.

**Live site:** [Swarlipi Studio](https://adityatandp.github.io/Swarlipi-Studio/)

---

## Features

- **Bhatkhande Notation Grid**: Structured Vibhag-based layout with Sam (`×`), Tali (`2`, `3`, etc.), and Khali (`०` / `0`) markers.
- **Taal Presets**: Built-in templates including Teentaal, Deepchandi, Bhajani, and more.
- **Script Toggle**: Switch seamlessly between **Devanagari** and **Roman** notation.
- **Virtual Swara Keypad & Keyboard Shortcuts**: Quickly insert Swaras along with modifiers—Komal, Tivra, Saptak dots (Mandra/Taar), Meend, Kan, Avagraha, and beat groupings.
- **Built-in Tanpura / Shruti Drone**: Integrated Web Audio API drone for practice while writing.
- **Multi-Page PDF Export**: Export directly to landscape A4 PDF with page numbering (*Page 1 of N*) and page-break protection so avartans/rows don't split across pages.
- **Simple Save & Open**: Save compositions as `.swarlipi` project files and reopen them anytime—no technical formats exposed to the user.
- **Auto-Save & Undo/Redo**: Browser auto-save protects your work against accidental refreshes.
- **PWA-Friendly**: Can be added to the home screen on mobile or installed as an app via Chrome/Edge on desktop.

---

## Getting Started

Select a note and choose Komal, Tivra, Taar, or Mandra to format it. Without a selection, choose one or more modifiers before entering a Swara; the highlighted modifiers apply to the next note only. Tap an active modifier again to cancel it.

### Run Locally
1. Place the editor file in a folder and name it `index.html` (for example, rename `swarlipi_editor.html`).
2. Double-click `index.html` to open it in any modern browser (Chrome, Edge, Safari, Firefox).

### Deploy with GitHub Pages
1. Add `index.html` to the root of this repository.
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select the `main` branch and `/ (root)` folder, then click **Save**.
5. GitHub Pages will publish the site and show its URL in the Pages settings.

No build command is required. Any updates pushed to the selected branch will be published automatically.

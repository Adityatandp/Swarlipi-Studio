import { expect, test } from '@playwright/test';
import {
  TAAL_SPECS,
  attachErrorMonitor,
  buildLegacyV1HtmlDoc,
  buildMalformedOrXssDoc,
  focusCell,
  getModifierStyleSignature,
  installAudioProbe,
  openApp,
  pasteIntoCell,
  pickKanNote,
  readAudioProbe,
  selectAllInCell,
  selectOptionByPattern,
  selectTaal,
  uploadSwarlipiFile,
  waitForServiceWorkerReady,
  type MalformedVector,
} from './helpers.ts';

test.describe('Tier 2 — Boundaries, Security & Bug Regressions', () => {
  const malformedVectors: readonly MalformedVector[] = [
    'invalid-json',
    'xss-img-onerror',
    'xss-script-tag',
    'missing-avartans',
    'empty-sections',
    'proto-taal',
    'unknown-taal',
    'missing-lyrics',
  ];

  for (const vector of malformedVectors) {
    test(`rejects malformed/XSS .swarlipi upload (${vector}) without executing JS or altering state`, async ({
      page,
    }) => {
      const monitor = attachErrorMonitor(page);
      const app = await openApp(page);

      // Seed existing sheet so we verify it stays completely untouched
      await app.titleInput.fill('Protected Existing Bandish');
      await focusCell(app.swaraCell(0, 0, 1));
      await app.swaraButton('सा').click();

      const payload = buildMalformedOrXssDoc(vector);
      await uploadSwarlipiFile(app, `${vector}.swarlipi`, payload);

      // Allow any async FileReader / DOM parse handlers to settle
      await page.waitForTimeout(150);

      expect(await monitor.xssTriggered(), `XSS executed for vector "${vector}"`).toBe(false);
      await expect(app.toastItems.first().or(app.dialog)).toBeVisible();
      await expect(app.titleInput).toHaveValue('Protected Existing Bandish');
      await expect(app.swaraCell(0, 0, 1)).toContainText('सा');
      await expect(page.locator('#app img[src="x"], #app script')).toHaveCount(0);

      monitor.assertClean();
    });
  }

  test('imports legacy v1 nested HTML .swarlipi safely into canonical flat marks', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    const legacyJson = buildLegacyV1HtmlDoc({
      swaras: [
        '<span class="tivra"><span class="dot-above">म</span></span>',
        '<span class="dot-above"><span class="tivra">म</span></span>',
        '<span class="komal"><span class="mandra">ध</span></span>',
        '<span class="taar">सा</span>',
        '<span class="swara-kan">नि</span>सा',
        '<span class="swara-group"><span class="komal">रे</span> <span class="komal">ग</span></span>',
        '<span class="swara-meend">प <span class="tivra">म</span></span>',
        '<img src=x onerror="window.__swarlipiXss=1">ग',
      ],
      lyrics: ['मो', 'रे', 'म', 'न', 'ला', 'ऽ', 'गो', 'रे'],
      taal: 'keherwa',
    });

    await uploadSwarlipiFile(app, 'legacy_v1.swarlipi', legacyJson);
    if (await app.dialog.isVisible({ timeout: 500 }).catch(() => false)) {
      await app.dialog.getByRole('button', { name: /open|replace|confirm|yes/i }).click();
    }

    expect(await monitor.xssTriggered()).toBe(false);
    await expect(app.titleInput).toHaveValue('Legacy Yaman v1');

    // Both v1 nesting orders normalize to identical flat canonical attributes
    const beat1Note = app.swaraCell(0, 0, 1).locator('.swara-note').first();
    const beat2Note = app.swaraCell(0, 0, 2).locator('.swara-note').first();
    await expect(beat1Note).toHaveAttribute('data-alteration', 'tivra');
    await expect(beat1Note).toHaveAttribute('data-octave', '1');
    await expect(beat2Note).toHaveAttribute('data-alteration', 'tivra');
    await expect(beat2Note).toHaveAttribute('data-octave', '1');
    expect(await getModifierStyleSignature(beat1Note)).toEqual(
      await getModifierStyleSignature(beat2Note),
    );

    // Zero nested .swara-note inside .swara-note
    await expect(page.locator('.swara-note .swara-note')).toHaveCount(0);

    // Legacy .mandra and .taar aliases mapped to data-octave -1 / 1
    const beat3Note = app.swaraCell(0, 0, 3).locator('.swara-note').first();
    await expect(beat3Note).toHaveAttribute('data-alteration', 'komal');
    await expect(beat3Note).toHaveAttribute('data-octave', '-1');
    await expect(app.swaraCell(0, 0, 4).locator('.swara-note').first()).toHaveAttribute(
      'data-octave',
      '1',
    );

    // Legacy Kan, Group, Meend preserved
    await expect(app.swaraCell(0, 0, 5).locator('.swara-kan')).toHaveCount(1);
    await expect(app.swaraCell(0, 0, 6).locator('.swara-group')).toHaveCount(1);
    await expect(app.swaraCell(0, 0, 7).locator('.swara-meend')).toHaveCount(1);

    // Dangerous <img> stripped cleanly while keeping text 'ग'
    await expect(app.swaraCell(0, 0, 8).locator('img')).toHaveCount(0);
    await expect(app.swaraCell(0, 0, 8)).toContainText('ग');

    monitor.assertClean();
  });

  test('keeps caret inside flat note span for multi-character Roman typing across both modifier orders', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    await app.scriptRomanButton.click();

    const orders: ReadonlyArray<{
      beat: number;
      first: 'komal' | 'tivra' | 'taar';
      second: 'komal' | 'tivra' | 'taar';
      expectedAlt: 'komal' | 'tivra';
      typed: string;
      expectedNote: string;
      trailing: string;
    }> = [
      {
        beat: 1,
        first: 'komal',
        second: 'taar',
        expectedAlt: 'komal',
        typed: 'Re Ga',
        expectedNote: 'Re',
        trailing: 'Ga',
      },
      {
        beat: 2,
        first: 'taar',
        second: 'komal',
        expectedAlt: 'komal',
        typed: 'Re Ga',
        expectedNote: 'Re',
        trailing: 'Ga',
      },
      {
        beat: 3,
        first: 'tivra',
        second: 'taar',
        expectedAlt: 'tivra',
        typed: 'Ma Pa',
        expectedNote: 'Ma',
        trailing: 'Pa',
      },
      {
        beat: 4,
        first: 'taar',
        second: 'tivra',
        expectedAlt: 'tivra',
        typed: 'Ma Pa',
        expectedNote: 'Ma',
        trailing: 'Pa',
      },
    ];

    for (const c of orders) {
      const cell = app.swaraCell(0, 0, c.beat);
      await focusCell(cell);

      const modBtn = (m: 'komal' | 'tivra' | 'taar') =>
        m === 'komal' ? app.komalButton : m === 'tivra' ? app.tivraButton : app.taarButton;

      await modBtn(c.first).click();
      await modBtn(c.second).click();

      // Type character-by-character just like a real user
      for (const ch of c.typed) {
        await page.keyboard.type(ch);
      }

      const modifiedNote = cell.locator(
        `.swara-note[data-alteration="${c.expectedAlt}"][data-octave="1"]`,
      );
      await expect(modifiedNote).toHaveCount(1);
      await expect(modifiedNote).toHaveText(c.expectedNote);

      // Trailing note must stay plain Shuddha outside the modified span
      await expect(cell).toContainText(c.trailing);
      const allNotes = cell.locator('.swara-note');
      const trailingNotes = await allNotes.evaluateAll(
        (els, name) =>
          els
            .filter((el) => (el.textContent ?? '').trim() === name)
            .map((el) => ({
              alt: el.getAttribute('data-alteration'),
              oct: el.getAttribute('data-octave'),
            })),
        c.trailing,
      );
      for (const tn of trailingNotes) {
        expect(tn.alt === null || tn.alt === 'shuddha').toBe(true);
        expect(tn.oct === null || tn.oct === '0').toBe(true);
      }
    }

    monitor.assertClean();
  });

  test('enforces click-order-invariant stacked modifiers, toggle-off, and mutual exclusivity', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    // Tivra -> Taar vs Taar -> Tivra
    const b1 = app.swaraCell(0, 0, 1);
    await focusCell(b1);
    await app.tivraButton.click();
    await app.taarButton.click();
    await app.swaraButton('म').click();

    const b2 = app.swaraCell(0, 0, 2);
    await focusCell(b2);
    await app.taarButton.click();
    await app.tivraButton.click();
    await app.swaraButton('म').click();

    const sig1 = await getModifierStyleSignature(b1.locator('.swara-note').first());
    const sig2 = await getModifierStyleSignature(b2.locator('.swara-note').first());
    expect(sig1).toEqual(sig2);
    expect(sig1.alteration).toBe('tivra');
    expect(sig1.octave).toBe('1');
    expect(sig1.before.content).not.toBe('none');

    // Komal -> Mandra vs Mandra -> Komal
    const b3 = app.swaraCell(0, 0, 3);
    await focusCell(b3);
    await app.komalButton.click();
    await app.mandraButton.click();
    await app.swaraButton('ध').click();

    const b4 = app.swaraCell(0, 0, 4);
    await focusCell(b4);
    await app.mandraButton.click();
    await app.komalButton.click();
    await app.swaraButton('ध').click();

    const sig3 = await getModifierStyleSignature(b3.locator('.swara-note').first());
    const sig4 = await getModifierStyleSignature(b4.locator('.swara-note').first());
    expect(sig3).toEqual(sig4);
    expect(sig3.alteration).toBe('komal');
    expect(sig3.octave).toBe('-1');

    // Re-clicking Komal on selected Komal note toggles it OFF (zero duplicate nesting)
    await selectAllInCell(page, b3);
    await app.komalButton.click();
    const afterToggle = await b3.locator('.swara-note').first().getAttribute('data-alteration');
    expect(afterToggle === null || afterToggle === 'shuddha').toBe(true);
    await expect(b3.locator('.swara-note .swara-note')).toHaveCount(0);

    // Mutual exclusivity: applying Taar to Mandra note replaces Mandra
    await selectAllInCell(page, b3);
    await app.taarButton.click();
    await expect(b3.locator('.swara-note').first()).toHaveAttribute('data-octave', '1');

    monitor.assertClean();
  });

  test('preserves non-zero horizontal space gap between adjacent modified notes', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    const cell = app.swaraCell(0, 0, 1);
    await focusCell(cell);
    await app.komalButton.click();
    await app.swaraButton('रे').click();
    await page.keyboard.type(' ');
    await app.komalButton.click();
    await app.swaraButton('ग').click();

    const gap = await cell.evaluate((el) => {
      const notes = el.querySelectorAll('.swara-note');
      if (notes.length < 2) return -1;
      const first = notes[0]!.getBoundingClientRect();
      const second = notes[1]!.getBoundingClientRect();
      return second.left - first.right;
    });

    expect(
      gap,
      'Expected visible space gap between adjacent modified notes (> 0px)',
    ).toBeGreaterThan(0);

    monitor.assertClean();
  });

  test('shows non-blocking musical validity hint when applying Komal to Sa/Pa or Tivra to Ga', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    const cases: ReadonlyArray<{ beat: number; swara: string; mod: 'komal' | 'tivra' }> = [
      { beat: 1, swara: 'सा', mod: 'komal' },
      { beat: 2, swara: 'प', mod: 'komal' },
      { beat: 3, swara: 'ग', mod: 'tivra' },
    ];

    for (const item of cases) {
      const cell = app.swaraCell(0, 0, item.beat);
      await focusCell(cell);
      await app.swaraButton(item.swara).click();
      await selectAllInCell(page, cell);
      await (item.mod === 'komal' ? app.komalButton : app.tivraButton).click();
      await expect(app.toastRegion).toBeVisible();
      await expect(app.toastRegion).toContainText(/komal|tivra|shuddha|achal|ma|re|ga|dha|ni/i);
    }

    monitor.assertClean();
  });

  test('allows Group/Meend on lyrics without placeholders while guarding Kan and modifier leaks', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    // Empty cell Group/Meend must NOT pre-fill fake "ग म" / "ग रे" swaras
    const emptySwara = app.swaraCell(0, 0, 1);
    await focusCell(emptySwara);
    await app.groupButton.click();
    await app.meendButton.click();
    await expect(emptySwara).toHaveText('');

    const emptyLyric = app.lyricCell(0, 0, 2);
    await focusCell(emptyLyric);
    await app.groupButton.click();
    await app.meendButton.click();
    await expect(emptyLyric).toHaveText('');

    const lyric1 = app.lyricCell(0, 0, 1);
    await focusCell(lyric1);
    await page.keyboard.type('मोरे');
    await selectAllInCell(page, lyric1);

    // Modifiers & Kan remain swara-only; Group & Meend work on lyrics!
    await app.komalButton.click();
    await app.groupButton.click();
    await selectAllInCell(page, lyric1);
    await app.meendButton.click();
    await pickKanNote(page, app, 'सा');

    await expect(lyric1.locator('.swara-note, .swara-kan')).toHaveCount(0);
    await expect(lyric1.locator('.swara-group')).toHaveCount(1);
    await expect(lyric1.locator('.swara-meend')).toHaveCount(1);
    await expect(lyric1).toContainText('मोरे');

    // Pending modifier must NOT leak into the next swara cell
    const swara2 = app.swaraCell(0, 0, 2);
    await focusCell(swara2);
    await app.swaraButton('ग').click();
    const swaraNote = swara2.locator('.swara-note');
    const noteCount = await swaraNote.count();
    if (noteCount > 0) {
      const leakedAlt = await swaraNote.first().getAttribute('data-alteration');
      expect(leakedAlt === null || leakedAlt === 'shuddha').toBe(true);
    } else {
      await expect(swara2).toContainText('ग');
    }

    monitor.assertClean();
  });

  test('sanitizes pasted rich HTML into safe plain text without executing scripts', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    const swara1 = app.swaraCell(0, 0, 1);
    await pasteIntoCell(page, swara1, '<b><img src="x" onerror="window.__xss=1">ग</b>', 'ग');

    expect(await monitor.xssTriggered()).toBe(false);
    await expect(swara1.locator('b, img, script')).toHaveCount(0);
    await expect(swara1).toContainText('ग');

    const lyric1 = app.lyricCell(0, 0, 1);
    await pasteIntoCell(
      page,
      lyric1,
      '<span style="color:red"><img src="x" onerror="window.__xss=1">मन</span>',
      'मन',
    );
    expect(await monitor.xssTriggered()).toBe(false);
    await expect(lyric1.locator('img, script')).toHaveCount(0);
    await expect(lyric1).toContainText('मन');

    monitor.assertClean();
  });

  test('isolates in-cell Undo from committed app history and maps Ctrl+Shift+Z to Redo', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    // Commit beat 1
    const beat1 = app.swaraCell(0, 0, 1);
    await focusCell(beat1);
    await app.swaraButton('सा').click();
    await beat1.blur();

    // Focus beat 2 and type uncommitted text
    const beat2 = app.swaraCell(0, 0, 2);
    await focusCell(beat2);
    await page.keyboard.type('रे');

    // Ctrl+Z while typing uncommitted text must NOT wipe beat 1's committed history
    await page.keyboard.press('ControlOrMeta+z');
    await expect(beat1).toContainText('सा');

    // Blur and commit beat 3, then test Ctrl+Z -> Ctrl+Shift+Z Redo
    await beat2.blur();
    const beat3 = app.swaraCell(0, 0, 3);
    await focusCell(beat3);
    await app.swaraButton('प').click();
    await beat3.blur();

    await page.keyboard.press('ControlOrMeta+z');
    await expect(beat3).toHaveText('');
    await page.keyboard.press('ControlOrMeta+Shift+z');
    await expect(beat3).toContainText('प');

    monitor.assertClean();
  });

  test('tracks metadata and section title edits in Undo/Redo history', async ({ page }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    await app.titleInput.fill('First Title');
    await app.titleInput.blur();
    await app.extendedMetaToggle.click();
    await app.ragaInput.fill('Darbari');
    await app.ragaInput.blur();
    await app.sectionTitleInput(0).fill('स्थायी मुख्य');
    await app.sectionTitleInput(0).blur();

    // Wait past any metadata debounce commit window
    await page.waitForTimeout(400);

    await app.undoButton.click();
    await expect(app.sectionTitleInput(0)).not.toHaveValue('स्थायी मुख्य');

    await app.redoButton.click();
    await expect(app.sectionTitleInput(0)).toHaveValue('स्थायी मुख्य');

    await app.undoButton.click();
    await app.undoButton.click();
    await expect(app.ragaInput).not.toHaveValue('Darbari');

    await app.redoButton.click();
    await expect(app.ragaInput).toHaveValue('Darbari');

    monitor.assertClean();
  });

  test('warns before truncating beats on shorter Taal switch and keeps all 16 beats on Cancel', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    const teentaal = TAAL_SPECS.find((t) => t.id === 'teentaal')!;
    const rupak = TAAL_SPECS.find((t) => t.id === 'rupak')!;

    await selectTaal(app, teentaal);
    await focusCell(app.swaraCell(0, 0, 16));
    await app.swaraButton('सा').click();
    await app.swaraCell(0, 0, 16).blur();

    // Attempt switch to Rupak (7 beats) -> must confirm before dropping beats 8..16
    await selectTaal(app, rupak);
    await expect(app.dialog).toBeVisible();
    await expect(app.dialog).toContainText(/8|16|beat|matra|truncat/i);

    await app.dialog.getByRole('button', { name: /^cancel$/i }).click();
    await expect(app.dialog).toBeHidden();
    await expect(app.beatCells(0, 0)).toHaveCount(16);
    await expect(app.swaraCell(0, 0, 16)).toContainText('सा');

    monitor.assertClean();
  });

  test('sanitizes whitespace-only and OS-invalid titles for .swarlipi downloads', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    await app.titleInput.fill('   ');
    await app.titleInput.blur();
    const [wsDownload] = await Promise.all([page.waitForEvent('download'), app.saveButton.click()]);
    const wsName = wsDownload.suggestedFilename();
    expect(wsName).not.toBe('.swarlipi');
    expect(wsName.endsWith('.swarlipi')).toBe(true);
    expect(wsName.slice(0, -'.swarlipi'.length).trim().length).toBeGreaterThan(0);

    await app.titleInput.fill('Raga Yaman: Bandish/1*');
    await app.titleInput.blur();
    const [spDownload] = await Promise.all([page.waitForEvent('download'), app.saveButton.click()]);
    const spName = spDownload.suggestedFilename();
    expect(spName).not.toMatch(/[:/*?"<>|\\]/);
    expect(spName.endsWith('.swarlipi')).toBe(true);

    monitor.assertClean();
  });

  test('survives rapid Tanpura OFF/ON race within 100ms, disconnects GainNode, and supports B key', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    await installAudioProbe(page);
    const app = await openApp(page);

    await selectOptionByPattern(app.tanpuraKeySelect, /^B(\b|\s|\/|\()/i);

    // Turn ON
    await app.tanpuraToggle.click();
    await expect(app.tanpuraToggle).toHaveAttribute('aria-pressed', 'true');
    await page.waitForTimeout(80);
    const afterFirstStart = await readAudioProbe(page);

    // Rapid OFF then ON within 100ms (inside legacy 320ms race window!)
    await app.tanpuraToggle.click();
    await expect(app.tanpuraToggle).toHaveAttribute('aria-pressed', 'false');
    await page.waitForTimeout(40);
    await app.tanpuraToggle.click();
    await expect(app.tanpuraToggle).toHaveAttribute('aria-pressed', 'true');

    // Wait well past legacy 320ms stale timer window
    await page.waitForTimeout(500);
    await expect(app.tanpuraToggle).toHaveAttribute('aria-pressed', 'true');

    const afterRace = await readAudioProbe(page);
    // At least one new oscillator started after the race and stays unstopped
    expect(afterRace.oscStarted).toBeGreaterThan(afterFirstStart.oscStarted);
    const newOscIds = afterRace.activeOscIds.slice(afterFirstStart.oscStarted);
    const stoppedSet = new Set(afterRace.stoppedOscIds);
    const survivingNewOscs = newOscIds.filter((id) => !stoppedSet.has(id));
    expect(
      survivingNewOscs.length,
      'Stale stop timer killed newly started Tanpura oscillators!',
    ).toBeGreaterThan(0);

    // Now stop cleanly and verify GainNode disconnect is called
    await app.tanpuraToggle.click();
    await page.waitForTimeout(450);
    const afterStop = await readAudioProbe(page);
    expect(afterStop.gainDisconnected).toBeGreaterThan(0);

    monitor.assertClean();
  });

  test('passes accessibility checks and mobile viewport (390×844) layout invariants', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    await page.setViewportSize({ width: 390, height: 844 });
    const app = await openApp(page);

    // <html lang="en">
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    // All visible icon-only buttons have accessible name
    const unnamedButtons = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('button'))
        .filter((btn) => {
          const rect = btn.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        })
        .filter((btn) => {
          const text = (btn.textContent ?? '').trim();
          const aria = (btn.getAttribute('aria-label') ?? '').trim();
          const labelledBy = (btn.getAttribute('aria-labelledby') ?? '').trim();
          return !text && !aria && !labelledBy;
        })
        .map((btn) => btn.className);
    });
    expect(unnamedButtons, `Icon buttons missing aria-label: ${unnamedButtons.join(', ')}`).toEqual(
      [],
    );

    // Metadata labels have valid 'for' attributes
    const orphanLabels = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('.meta-grid label, header label'))
        .filter((lbl) => !lbl.getAttribute('for'))
        .map((lbl) => lbl.textContent?.trim());
    });
    expect(orphanLabels).toEqual([]);

    // Cells have role="textbox" and beat-specific aria-label
    await expect(app.swaraCell(0, 0, 1)).toHaveAttribute('role', 'textbox');
    await expect(app.lyricCell(0, 0, 1)).toHaveAttribute('role', 'textbox');

    // Delete line button is reachable without hover (focus/touch)
    const delBtn = app.deleteLineButton(0, 0);
    await focusCell(app.swaraCell(0, 0, 1));
    await expect(delBtn).toBeVisible();

    // Toast does not overlap header on mobile 390x844
    await app.swaraButton('सा').click();
    await selectAllInCell(page, app.swaraCell(0, 0, 1));
    await app.komalButton.click();
    await expect(app.toastItems.first()).toBeVisible();

    const overlap = await page.evaluate(() => {
      const header = document.querySelector('.studio-header, header');
      const toast = document.querySelector('.toast');
      if (!header || !toast) return false;
      const hRect = header.getBoundingClientRect();
      const tRect = toast.getBoundingClientRect();
      return (
        tRect.top < hRect.bottom &&
        tRect.bottom > hRect.top &&
        tRect.left < hRect.right &&
        tRect.right > hRect.left
      );
    });
    expect(overlap, 'Toast overlaps header on mobile 390x844 viewport').toBe(false);

    // No clipped horizontal overflow on print emulation
    await page.emulateMedia({ media: 'print' });
    const printOverflow = await page.evaluate(() => {
      const sheet = document.querySelector('.sheet-paper');
      if (!sheet) return false;
      return sheet.scrollWidth > sheet.clientWidth + 2;
    });
    expect(printOverflow).toBe(false);
    await page.emulateMedia({ media: 'screen' });

    monitor.assertClean();
  });

  test('loads app and self-hosted fonts offline after Service Worker activation', async ({
    page,
    context,
  }) => {
    const monitor = attachErrorMonitor(page);
    await openApp(page);

    const swReady = await waitForServiceWorkerReady(page);
    expect(swReady, 'Service Worker must be active before testing offline reload').toBe(true);

    // Force browser offline mode and reload
    await context.setOffline(true);
    try {
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('lang', 'en');
      await expect(page.getByRole('textbox').first()).toBeVisible();

      const loadedFonts = await page.evaluate(async () => {
        await document.fonts.ready;
        return Array.from(document.fonts)
          .filter((f) => f.status === 'loaded')
          .map((f) => f.family);
      });
      expect(loadedFonts.length).toBeGreaterThan(0);
    } finally {
      await context.setOffline(false);
    }

    monitor.assertClean({ allowConsoleErrors: true });
  });
});

import { expect, test } from '@playwright/test';
import {
  SECTION_PRESET_PATTERNS,
  TAAL_SPECS,
  attachErrorMonitor,
  focusCell,
  openApp,
  pickKanNote,
  readDownloadText,
  selectAllInCell,
  selectTaal,
  uploadSwarlipiFile,
  waitForAutoSave,
} from './helpers.ts';

test.describe('Tier 3 — Cross-Feature Combinations', () => {
  test('preserves Komal, Tivra, Taar, Mandra, Kan, Group, and Meend across Deva -> Roman -> Compact -> Deva', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    // Beat 1: Komal + Mandra नि
    const b1 = app.swaraCell(0, 0, 1);
    await focusCell(b1);
    await app.komalButton.click();
    await app.mandraButton.click();
    await app.swaraButton('नि').click();

    // Beat 2: Tivra + Taar म
    const b2 = app.swaraCell(0, 0, 2);
    await focusCell(b2);
    await app.tivraButton.click();
    await app.taarButton.click();
    await app.swaraButton('म').click();

    // Beat 3: Kan on सा
    const b3 = app.swaraCell(0, 0, 3);
    await focusCell(b3);
    await pickKanNote(page, app, 'प');
    await app.swaraButton('सा').click();

    // Beat 4: Group (रे॒ ग॒)
    const b4 = app.swaraCell(0, 0, 4);
    await focusCell(b4);
    await app.komalButton.click();
    await app.swaraButton('रे').click();
    await page.keyboard.type(' ');
    await app.komalButton.click();
    await app.swaraButton('ग').click();
    await selectAllInCell(page, b4);
    await app.groupButton.click();

    // Beat 5: Meend (प म॑)
    const b5 = app.swaraCell(0, 0, 5);
    await focusCell(b5);
    await app.swaraButton('प').click();
    await page.keyboard.type(' ');
    await app.tivraButton.click();
    await app.swaraButton('म').click();
    await selectAllInCell(page, b5);
    await app.meendButton.click();

    const verifyMarksIntact = async () => {
      await expect(
        b1.locator('.swara-note[data-alteration="komal"][data-octave="-1"]'),
      ).toHaveCount(1);
      await expect(b2.locator('.swara-note[data-alteration="tivra"][data-octave="1"]')).toHaveCount(
        1,
      );
      await expect(b3.locator('.swara-kan')).toHaveCount(1);
      await expect(b4.locator('.swara-group')).toHaveCount(1);
      await expect(b5.locator('.swara-meend')).toHaveCount(1);
    };

    // Devanagari -> Roman Full
    await app.scriptRomanButton.click();
    await expect(b1).toContainText('Ni');
    await expect(b2).toContainText('Ma');
    await expect(b3).toContainText('Sa');
    await verifyMarksIntact();

    // Roman Full -> Roman Compact
    await app.scriptCompactButton.click();
    await expect(b1).toContainText('N');
    await expect(b2).toContainText('M');
    await expect(b3).toContainText('S');
    await verifyMarksIntact();

    // Roman Compact -> Devanagari
    await app.scriptDevaButton.click();
    await expect(b1).toContainText('नि');
    await expect(b2).toContainText('म');
    await expect(b3).toContainText('सा');
    await verifyMarksIntact();

    monitor.assertClean();
  });

  test('reflows beats on Taal switch, supports Undo/Redo, and persists across reload', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    let app = await openApp(page);

    const teentaal = TAAL_SPECS.find((t) => t.id === 'teentaal')!;
    const rupak = TAAL_SPECS.find((t) => t.id === 'rupak')!;

    await selectTaal(app, teentaal);
    await focusCell(app.swaraCell(0, 0, 1));
    await app.swaraButton('सा').click();
    await focusCell(app.swaraCell(0, 0, 9));
    await app.swaraButton('प').click();
    await app.swaraCell(0, 0, 9).blur();

    // Switch to shorter taal and choose Reflow mode
    await selectTaal(app, rupak);
    await expect(app.dialog).toBeVisible();
    const reflowBtn = app.dialog.getByRole('button', { name: /reflow/i }).first();
    await expect(reflowBtn).toBeVisible();
    await reflowBtn.click();

    // Reflow wraps 16 beats into multiple 7-beat avartans without losing beat 9 ('प')
    await expect(app.beatCells(0, 0)).toHaveCount(7);
    const allSectionText = (await app.sectionBlock(0).textContent()) ?? '';
    expect(allSectionText).toContain('सा');
    expect(allSectionText).toContain('प');

    // Undo restores single 16-beat Teentaal line
    await app.undoButton.click();
    await expect(app.beatCells(0, 0)).toHaveCount(16);
    await expect(app.swaraCell(0, 0, 9)).toContainText('प');

    // Redo re-applies Reflow
    await app.redoButton.click();
    await expect(app.beatCells(0, 0)).toHaveCount(7);

    // Wait for auto-save and reload
    await waitForAutoSave(page, app);
    await page.reload();
    app = await openApp(page);

    await expect(app.beatCells(0, 0)).toHaveCount(7);
    expect((await app.sectionBlock(0).textContent()) ?? '').toContain('प');

    monitor.assertClean();
  });

  test('combines section edits, duplicate line, move line, and .swarlipi save/re-open', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    await app.titleInput.fill('Combo Structure Test');
    await app.sectionTitleInput(0).fill('स्थायी');
    await focusCell(app.swaraCell(0, 0, 1));
    await app.swaraButton('ग').click();

    // Duplicate line 1, alter duplicate line 2, move line 2 up
    await app.duplicateLineButton(0, 0).click();
    await expect(app.avartanRows(0)).toHaveCount(2);
    await focusCell(app.swaraCell(0, 1, 2));
    await app.tivraButton.click();
    await app.swaraButton('म').click();
    await app.moveLineUpButton(0, 1).click();

    // Add Antara section with a note
    await app.sectionPresetButton(SECTION_PRESET_PATTERNS.antara).click();
    await app.sectionTitleInput(1).fill('अंतरा मुख्य');
    await focusCell(app.swaraCell(1, 0, 1));
    await app.taarButton.click();
    await app.swaraButton('सा').click();
    await app.swaraCell(1, 0, 1).blur();

    // Save .swarlipi and re-open after New reset
    const [download] = await Promise.all([page.waitForEvent('download'), app.saveButton.click()]);
    const savedText = await readDownloadText(download);

    await app.newButton.click();
    await expect(app.dialog).toBeVisible();
    await app.dialog.getByRole('button', { name: /^create new sheet$/i }).click();
    await expect(app.dialog).toBeHidden();
    await expect(app.sectionBlocks).toHaveCount(1);

    await uploadSwarlipiFile(app, download.suggestedFilename(), savedText);
    if (await app.dialog.isVisible({ timeout: 500 }).catch(() => false)) {
      await app.dialog.getByRole('button', { name: /open|replace|confirm|yes/i }).click();
    }

    await expect(app.titleInput).toHaveValue('Combo Structure Test');
    await expect(app.sectionBlocks).toHaveCount(2);
    await expect(app.sectionTitleInput(0)).toHaveValue('स्थायी');
    await expect(app.sectionTitleInput(1)).toHaveValue('अंतरा मुख्य');
    await expect(app.avartanRows(0)).toHaveCount(2);
    await expect(
      app.swaraCell(0, 0, 2).locator('.swara-note[data-alteration="tivra"]'),
    ).toHaveCount(1);
    await expect(app.swaraCell(0, 1, 1)).toContainText('ग');
    await expect(app.swaraCell(1, 0, 1).locator('.swara-note[data-octave="1"]')).toHaveCount(1);

    monitor.assertClean();
  });

  test('renders clean print media (@media print) with hidden chrome, no lyric dots, white bg, wrapped metadata, and intact marks', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    await app.titleInput.fill('Print Parity Composition');
    await app.ragaInput.fill('Yaman (Kalyan Thaat — Evening)');
    await app.extendedMetaToggle.click();
    await app.aarohInput.fill('नि़ रे ग म॑ ध नि सां');

    const beat1 = app.swaraCell(0, 0, 1);
    await focusCell(beat1);
    await app.tivraButton.click();
    await app.taarButton.click();
    await app.swaraButton('म').click();

    await page.emulateMedia({ media: 'print' });

    // Chrome hidden
    await expect(app.header).toBeHidden();
    await expect(app.keypad).toBeHidden();
    await expect(page.locator('.line-actions').first()).toBeHidden();

    // Sheet background is crisp white
    const sheetBg = await page.evaluate(() => {
      const sheet = document.querySelector('.sheet-paper');
      return sheet ? window.getComputedStyle(sheet).backgroundColor : '';
    });
    expect(sheetBg).toMatch(/rgb\(\s*255\s*,\s*255\s*,\s*255\s*\)/);

    // Empty lyric cells hide placeholder dot '·'
    const lyricDotContent = await app.lyricCell(0, 0, 2).evaluate((el) => {
      return window.getComputedStyle(el, '::before').content;
    });
    expect(lyricDotContent === 'none' || lyricDotContent === '""' || lyricDotContent === '').toBe(
      true,
    );

    // Wrapped static metadata visible in print mode
    const metaText = await page.evaluate(() => {
      const printValues = Array.from(document.querySelectorAll('.meta-value-print'));
      return printValues.map((el) => el.textContent ?? '').join(' ');
    });
    if (metaText.length > 0) {
      expect(metaText).toContain('Yaman');
    } else {
      await expect(app.ragaInput).toBeVisible();
    }

    // Swara modifier mark stays intact (non-empty ::before)
    const beforeContent = await beat1
      .locator('.swara-note')
      .first()
      .evaluate((el) => {
        return window.getComputedStyle(el, '::before').content;
      });
    expect(beforeContent).not.toBe('none');

    await page.emulateMedia({ media: 'screen' });
    monitor.assertClean();
  });

  test('displays Kan on modified swara, Group, Andolan, and Meend inside dense 4-note Chaugun beat without vertical clipping', async ({
    page,
  }) => {
    const monitor = attachErrorMonitor(page);
    const app = await openApp(page);

    const teentaal = TAAL_SPECS.find((t) => t.id === 'teentaal')!;
    await selectTaal(app, teentaal);

    // Beat 9: dense 4-note Chaugun group with modifiers
    const beat9 = app.swaraCell(0, 0, 9);
    await focusCell(beat9);
    await app.mandraButton.click();
    await app.swaraButton('नि').click();
    await page.keyboard.type(' ');
    await app.swaraButton('रे').click();
    await page.keyboard.type(' ');
    await app.swaraButton('ग').click();
    await page.keyboard.type(' ');
    await app.tivraButton.click();
    await app.taarButton.click();
    await app.swaraButton('म').click();
    await selectAllInCell(page, beat9);
    await app.groupButton.click();

    // Beat 1: Kan on modified swara
    const beat1 = app.swaraCell(0, 0, 1);
    await focusCell(beat1);
    await app.tivraButton.click();
    await pickKanNote(page, app, 'म');
    await app.swaraButton('प').click();

    // Beat 2: Andolan on Komal note
    const beat2 = app.swaraCell(0, 0, 2);
    await focusCell(beat2);
    await app.komalButton.click();
    await app.swaraButton('ध').click();
    await selectAllInCell(page, beat2);
    await app.andolanButton.click();

    // Beat 3: Meend phrase
    const beat3 = app.swaraCell(0, 0, 3);
    await focusCell(beat3);
    await app.swaraButton('प').click();
    await page.keyboard.type(' ');
    await app.swaraButton('ग').click();
    await selectAllInCell(page, beat3);
    await app.meendButton.click();

    // Check zero vertical clipping on all populated dense cells (small rounding tolerance 4px)
    for (const cell of [beat1, beat2, beat3, beat9]) {
      const overflow = await cell.evaluate((el) => ({
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
      }));
      expect(
        overflow.scrollHeight,
        `Vertical clipping detected: scrollHeight=${overflow.scrollHeight} > clientHeight=${overflow.clientHeight}`,
      ).toBeLessThanOrEqual(overflow.clientHeight + 4);
    }

    monitor.assertClean();
  });
});

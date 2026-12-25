import { describe, expect, it } from 'vitest';
import { sanitizeFilename } from '../../src/core';

describe('sanitizeFilename', () => {
  it('falls back safely on empty, null, undefined, whitespace, and punctuation-only titles', () => {
    expect(sanitizeFilename('')).toBe('swarlipi_composition');
    expect(sanitizeFilename('   \t\n  ')).toBe('swarlipi_composition');
    expect(sanitizeFilename('///:::**???')).toBe('swarlipi_composition');
    expect(sanitizeFilename(null, 'custom_fallback')).toBe('custom_fallback');
    expect(sanitizeFilename(undefined)).toBe('swarlipi_composition');
  });

  it('strips illegal Windows/macOS/Linux path characters and control bytes', () => {
    const dirty = 'Raag Yaman / Bandish: 1*? "<>|\\\x00\x1f';
    const clean = sanitizeFilename(dirty);
    expect(clean).toBe('Raag_Yaman_Bandish_1');
    expect(clean).not.toMatch(/[/\\:*?"<>|]/);
    expect(Array.from(clean).some((ch) => ch.charCodeAt(0) <= 0x1f)).toBe(false);
  });

  it('preserves Devanagari Unicode letters and combining marks', () => {
    const title = 'राग यमन – बंदिश १';
    const clean = sanitizeFilename(title);
    expect(clean).toBe('राग_यमन_बंदिश_१');
  });

  it('guards Windows reserved device names', () => {
    expect(sanitizeFilename('CON')).toBe('CON_file');
    expect(sanitizeFilename('prn.backup')).toBe('prn.backup_file');
    expect(sanitizeFilename('AUX')).toBe('AUX_file');
    expect(sanitizeFilename('nul')).toBe('nul_file');
    expect(sanitizeFilename('COM1')).toBe('COM1_file');
    expect(sanitizeFilename('LPT9')).toBe('LPT9_file');
  });

  it('caps filename length safely without trailing separators', () => {
    const longTitle = 'A'.repeat(160);
    const clean = sanitizeFilename(longTitle);
    expect(clean.length).toBeLessThanOrEqual(100);
    expect(clean).not.toMatch(/[._\s-]$/);
  });
});

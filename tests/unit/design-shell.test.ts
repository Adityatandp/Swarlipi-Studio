import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function readPngDimensions(relPath: string): { width: number; height: number } {
  const buf = fs.readFileSync(path.join(ROOT, relPath));
  // PNG signature: 8 bytes, IHDR chunk length (4) + "IHDR" (4), width (4 BE), height (4 BE)
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  expect(buf.subarray(0, 8).equals(pngSig), `${relPath} must have a valid PNG signature`).toBe(
    true,
  );
  expect(buf.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

describe('Design System & PWA Shell (M1)', () => {
  it('index.html uses lang="en" with zero external CDNs, inline JS, or inline event handlers', () => {
    const html = readText('index.html');
    const doc = new DOMParser().parseFromString(html, 'text/html');

    expect(doc.documentElement.getAttribute('lang')).toBe('en');
    expect(doc.querySelector('#app')).not.toBeNull();
    expect(doc.querySelector('link[rel="manifest"]')?.getAttribute('href')).toBe(
      './manifest.webmanifest',
    );

    const externalLinks = Array.from(doc.querySelectorAll('link[href]')).filter((el) =>
      /^https?:\/\//i.test(el.getAttribute('href') ?? ''),
    );
    expect(externalLinks).toHaveLength(0);

    const scripts = Array.from(doc.querySelectorAll('script'));
    expect(scripts.length).toBeGreaterThan(0);
    for (const script of scripts) {
      const src = script.getAttribute('src') ?? '';
      expect(src, 'Every script must be an external local module').not.toBe('');
      expect(/^https?:\/\//i.test(src), `No CDN script allowed: ${src}`).toBe(false);
      expect(script.textContent?.trim() ?? '').toBe('');
    }

    const allElements = Array.from(doc.querySelectorAll('*'));
    for (const el of allElements) {
      for (const attr of Array.from(el.attributes)) {
        expect(
          attr.name.toLowerCase().startsWith('on'),
          `Inline event handler forbidden on <${el.tagName}>: ${attr.name}`,
        ).toBe(false);
      }
    }
  });

  it('manifest.webmanifest is valid JSON with relative scope and existing PNG/SVG icons', () => {
    interface ManifestIcon {
      src: string;
      sizes: string;
      type: string;
      purpose?: string;
    }
    interface WebManifest {
      start_url: string;
      scope: string;
      display: string;
      theme_color: string;
      background_color: string;
      icons: ManifestIcon[];
    }

    const manifest = JSON.parse(readText('public/manifest.webmanifest')) as WebManifest;
    expect(manifest.start_url).toBe('./');
    expect(manifest.scope).toBe('./');
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBe('#7a1f2d');
    expect(manifest.background_color).toBe('#faf6f0');
    expect(manifest.icons.length).toBeGreaterThanOrEqual(4);

    for (const icon of manifest.icons) {
      const rel = path.join('public', icon.src.replace(/^\.\//, ''));
      expect(fs.existsSync(path.join(ROOT, rel)), `Missing icon: ${rel}`).toBe(true);
      if (icon.type === 'image/png') {
        const dims = readPngDimensions(rel);
        const [expectedW, expectedH] = icon.sizes.split('x').map(Number);
        expect(dims).toEqual({ width: expectedW, height: expectedH });
      }
    }

    const hasMaskable = manifest.icons.some(
      (i) => i.purpose === 'maskable' && i.sizes === '512x512',
    );
    expect(hasMaskable).toBe(true);
    expect(readPngDimensions('public/icons/apple-touch-icon.png')).toEqual({
      width: 180,
      height: 180,
    });
  });

  it('public/sw.js exists and contains precache placeholders and lifecycle handlers', () => {
    const sw = readText('public/sw.js');
    expect(sw).toContain('__SW_CACHE_VERSION__');
    expect(sw).toContain('__SW_PRECACHE_ASSETS__');
    expect(sw).toContain("addEventListener('install'");
    expect(sw).toContain("addEventListener('activate'");
    expect(sw).toContain("addEventListener('fetch'");
    expect(sw).toContain('SKIP_WAITING');
  });

  it('notation.css enforces block flow in .cell-swara, non-clipping min-height, and canonical flat mark selectors', () => {
    const css = readText('src/styles/notation.css');
    const cellSwaraMatch = css.match(/\.cell-swara\s*\{([^}]*)\}/);
    expect(cellSwaraMatch).not.toBeNull();
    const cellSwaraBody = cellSwaraMatch?.[1] ?? '';
    expect(cellSwaraBody).toContain('display: block');
    expect(cellSwaraBody).not.toMatch(/display:\s*flex/);
    expect(cellSwaraBody).toContain('min-height:');
    expect(cellSwaraBody).not.toMatch(/(?:^|[;\s])height:\s*\d+/);

    // Canonical flat attribute selectors for click-order-invariant stacking
    expect(css).toContain(".swara-note[data-alteration='komal']::after");
    expect(css).toContain(".swara-note[data-alteration='tivra']::before");
    expect(css).toContain(".swara-note[data-octave='1']::before");
    expect(css).toContain(".swara-note[data-octave='2']::before");
    expect(css).toContain(".swara-note[data-octave='-1']::after");
    expect(css).toContain(".swara-note[data-octave='-2']::after");
    expect(css).toContain(".swara-note[data-alteration='tivra'][data-octave='1']::before");
    expect(css).toContain(".swara-note[data-alteration='tivra'][data-octave='2']::before");
    expect(css).toContain(".swara-note[data-alteration='komal'][data-octave='-1']::after");
    expect(css).toContain(".swara-note[data-alteration='komal'][data-octave='-2']::after");
  });

  it('print.css defines A4 landscape @page, print chrome hiding, pagination guards, and PDF stage', () => {
    const css = readText('src/styles/print.css');
    expect(css).toMatch(/@page\s*\{[^}]*size:\s*A4\s+landscape/);
    expect(css).toContain('@media print');
    expect(css).toContain('.pdf-export-stage');
    expect(css).toContain('break-inside: avoid');
    expect(css).toContain('break-after: avoid');
    expect(css).toContain('.cell-lyric:empty::before');
    expect(css).toContain('.beat-cell.selected');
  });
});

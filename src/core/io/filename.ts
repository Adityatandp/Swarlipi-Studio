const WINDOWS_RESERVED_NAMES = new Set<string>([
  'CON',
  'PRN',
  'AUX',
  'NUL',
  'COM1',
  'COM2',
  'COM3',
  'COM4',
  'COM5',
  'COM6',
  'COM7',
  'COM8',
  'COM9',
  'LPT1',
  'LPT2',
  'LPT3',
  'LPT4',
  'LPT5',
  'LPT6',
  'LPT7',
  'LPT8',
  'LPT9',
]);

// eslint-disable-next-line no-control-regex
const INVALID_FILENAME_CHARS_RE = /[/\\:*?"<>|\x00-\x1f\x7f]+/g;
const DISALLOWED_CHARS_RE = /[^\p{L}\p{M}\p{N}._-]+/gu;
const MAX_FILENAME_LENGTH = 100;

const DEFAULT_FALLBACK_FILENAME = 'swarlipi_composition';
const RESERVED_SUFFIX = '_file';

function sanitizeRawStem(raw: string): string {
  return raw
    .normalize('NFC')
    .replace(INVALID_FILENAME_CHARS_RE, ' ')
    .replace(/\s+/g, '_')
    .replace(DISALLOWED_CHARS_RE, '_')
    .replace(/_+/g, '_')
    .replace(/^[._\s-]+|[._\s-]+$/g, '');
}

function splitGraphemes(text: string): string[] {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text), (part) => part.segment);
  }
  // Fallback: keep combining marks (\p{M}) attached to their preceding base code point.
  const clusters: string[] = [];
  for (const ch of Array.from(text)) {
    if (clusters.length > 0 && /^\p{M}$/u.test(ch)) {
      clusters[clusters.length - 1] += ch;
    } else {
      clusters.push(ch);
    }
  }
  return clusters;
}

function truncateByGrapheme(stem: string, maxLen: number): string {
  if (stem.length <= maxLen) {
    return stem;
  }
  let out = '';
  for (const cluster of splitGraphemes(stem)) {
    if (out.length + cluster.length > maxLen) {
      break;
    }
    out += cluster;
  }
  return out.replace(/[._\s-]+$/g, '');
}

function applyMaxLengthAndReservedGuard(rawStem: string, fallback: string): string {
  let stem = truncateByGrapheme(rawStem, MAX_FILENAME_LENGTH);
  if (!stem) {
    return fallback;
  }

  const upperBase = (stem.split('.')[0] ?? '').toUpperCase();
  if (WINDOWS_RESERVED_NAMES.has(upperBase)) {
    const maxBaseLen = Math.max(1, MAX_FILENAME_LENGTH - RESERVED_SUFFIX.length);
    stem = truncateByGrapheme(stem, maxBaseLen) || upperBase;
    return `${stem}${RESERVED_SUFFIX}`;
  }

  return stem;
}

/**
 * Sanitize a composition title into a safe cross-OS filename stem (no extension).
 * - Strips invalid Windows/macOS/Linux path characters and control chars.
 * - Preserves Unicode letters, Devanagari combining marks (`\p{M}`), and digits.
 * - Collapses whitespace and redundant underscores cleanly.
 * - Truncates on grapheme boundaries so Devanagari combining marks are never split from base letters.
 * - Guards against Windows reserved device names (`CON`, `PRN`, `AUX`, `NUL`, `COM1-9`, `LPT1-9`)
 *   while keeping total length `<= 100`.
 * - Sanitizes `fallback` and defaults to `'swarlipi_composition'` when empty or invalid.
 */
export function sanitizeFilename(
  title: string | null | undefined,
  fallback = DEFAULT_FALLBACK_FILENAME,
): string {
  const sanitizedFallbackRaw = typeof fallback === 'string' ? sanitizeRawStem(fallback) : '';
  const safeFallback = sanitizedFallbackRaw
    ? applyMaxLengthAndReservedGuard(sanitizedFallbackRaw, DEFAULT_FALLBACK_FILENAME)
    : DEFAULT_FALLBACK_FILENAME;

  if (typeof title !== 'string') {
    return safeFallback;
  }

  const stem = sanitizeRawStem(title);
  if (!stem) {
    return safeFallback;
  }

  return applyMaxLengthAndReservedGuard(stem, safeFallback);
}

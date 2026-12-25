import type { SwaraAlteration, SwaraPitch } from './types';

/** Swaras that admit a komal (flattened) vikrit form in Hindustani classical music. */
export const KOMAL_ALLOWED_PITCHES: ReadonlySet<SwaraPitch> = new Set<SwaraPitch>([
  'R',
  'G',
  'D',
  'N',
]);

/** Swaras that admit a tivra (sharpened) vikrit form in Hindustani classical music. */
export const TIVRA_ALLOWED_PITCHES: ReadonlySet<SwaraPitch> = new Set<SwaraPitch>(['M']);

const PITCH_DISPLAY_NAME: Readonly<Record<SwaraPitch, string>> = {
  S: 'Sa (सा)',
  R: 'Re (रे)',
  G: 'Ga (ग)',
  M: 'Ma (म)',
  P: 'Pa (प)',
  D: 'Dha (ध)',
  N: 'Ni (नि)',
};

/**
 * Returns a gentle, non-blocking musical hint when an alteration is applied to
 * a swara that does not normally take that vikrit form in Hindustani classical music.
 * Returns `null` when the combination is musically standard or pitch is unknown.
 */
export function getAlterationHint(
  pitch: SwaraPitch | undefined,
  alteration: SwaraAlteration,
): string | null {
  if (!pitch || alteration === 'shuddha') {
    return null;
  }

  if (alteration === 'komal' && !KOMAL_ALLOWED_PITCHES.has(pitch)) {
    if (pitch === 'S' || pitch === 'P') {
      return `In Hindustani classical music, ${PITCH_DISPLAY_NAME[pitch]} is an achal (immovable) swara and has no komal form. Komal applies to Re, Ga, Dha, and Ni.`;
    }
    return `In Hindustani classical music, ${PITCH_DISPLAY_NAME[pitch]} has only shuddha and tivra forms. Komal applies to Re, Ga, Dha, and Ni.`;
  }

  if (alteration === 'tivra' && !TIVRA_ALLOWED_PITCHES.has(pitch)) {
    return `In Hindustani classical music, tivra applies only to Ma (म), not ${PITCH_DISPLAY_NAME[pitch]}.`;
  }

  return null;
}

/** Standard Hindustani swara order within one saptak. */
export const SWARA_ORDER: readonly SwaraPitch[] = ['S', 'R', 'G', 'M', 'P', 'D', 'N'];

/** Standard 12 chromatic keys for Sa reference pitch (includes B at 246.94 Hz). */
export interface SaKeyOption {
  readonly key: string;
  readonly label: string;
  readonly frequencyHz: number;
}

export const SA_KEY_OPTIONS: readonly SaKeyOption[] = [
  { key: 'C', label: 'C (Safed 1)', frequencyHz: 130.81 },
  { key: 'C#', label: 'C# (Kali 1)', frequencyHz: 138.59 },
  { key: 'D', label: 'D (Safed 2)', frequencyHz: 146.83 },
  { key: 'D#', label: 'D# (Kali 2)', frequencyHz: 155.56 },
  { key: 'E', label: 'E (Safed 3)', frequencyHz: 164.81 },
  { key: 'F', label: 'F (Safed 4)', frequencyHz: 174.61 },
  { key: 'F#', label: 'F# (Kali 3)', frequencyHz: 185.0 },
  { key: 'G', label: 'G (Safed 5)', frequencyHz: 196.0 },
  { key: 'G#', label: 'G# (Kali 4)', frequencyHz: 207.65 },
  { key: 'A', label: 'A (Safed 6)', frequencyHz: 220.0 },
  { key: 'A#', label: 'A# (Kali 5)', frequencyHz: 233.08 },
  { key: 'B', label: 'B (Safed 7)', frequencyHz: 246.94 },
];

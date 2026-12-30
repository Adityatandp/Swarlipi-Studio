import { SA_KEY_OPTIONS, type PluginContext, type SwarlipiPlugin } from '../../core';
import { el, svg } from '../../ui/dom';

export const TANPURA_PREFS_KEY = 'swarlipi_studio_tanpura_prefs_v1';
const FADE_OUT_MS = 220;
const CLEANUP_BUFFER_MS = 50;
const MASTER_GAIN_SCALE = 0.24;

export type TanpuraTuningId = 'sa-pa' | 'sa-ma' | 'sa-ni';

export interface TanpuraTuning {
  readonly id: TanpuraTuningId;
  readonly label: string;
  readonly description: string;
  /** Authentic 4-string tanpura ratios: [string1 (Pa/Ma/Ni), Madhya Sa, Madhya Sa, Mandra Sa]. */
  readonly ratios: readonly [number, number, number, number];
}

export const TANPURA_TUNINGS: readonly TanpuraTuning[] = [
  {
    id: 'sa-pa',
    label: 'Sa–Pa',
    description: 'Pancham tuning (Pa · Sa · Sa · Sạ)',
    ratios: [0.75, 1, 1, 0.5],
  },
  {
    id: 'sa-ma',
    label: 'Sa–Ma',
    description: 'Madhyam tuning for Pa-varjya ragas (Ma · Sa · Sa · Sạ)',
    ratios: [2 / 3, 1, 1, 0.5],
  },
  {
    id: 'sa-ni',
    label: 'Sa–Ni',
    description: 'Nishad tuning for Marwa/Puriya/Sohni (Ni · Sa · Sa · Sạ)',
    ratios: [15 / 16, 1, 1, 0.5],
  },
];

export interface TanpuraPrefs {
  key: string;
  tuning: TanpuraTuningId;
  volume: number;
}

const DEFAULT_PREFS: TanpuraPrefs = {
  key: 'C#',
  tuning: 'sa-pa',
  volume: 0.35,
};

const VALID_KEY_SET = new Set(SA_KEY_OPTIONS.map((k) => k.key));
const VALID_TUNING_MAP = new Map<TanpuraTuningId, TanpuraTuning>(
  TANPURA_TUNINGS.map((t) => [t.id, t]),
);

const STRING_DETUNE_CENTS: readonly [number, number, number, number] = [-1.2, -0.7, 0.8, 0];
const STRING_TYPES: readonly [OscillatorType, OscillatorType, OscillatorType, OscillatorType] = [
  'sawtooth',
  'triangle',
  'triangle',
  'sawtooth',
];

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_PREFS.volume;
  return Math.max(0, Math.min(1, value));
}

export function getSaFrequency(key: string): number {
  const found = SA_KEY_OPTIONS.find((opt) => opt.key === key);
  return found ? found.frequencyHz : 138.59;
}

export function computeStringFrequencies(
  baseFrequencyHz: number,
  tuningId: TanpuraTuningId,
): readonly [number, number, number, number] {
  const tuning = VALID_TUNING_MAP.get(tuningId) ?? TANPURA_TUNINGS[0]!;
  return [
    baseFrequencyHz * tuning.ratios[0],
    baseFrequencyHz * tuning.ratios[1],
    baseFrequencyHz * tuning.ratios[2],
    baseFrequencyHz * tuning.ratios[3],
  ];
}

export function loadTanpuraPrefs(storage?: Storage): TanpuraPrefs {
  try {
    const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!target) return { ...DEFAULT_PREFS };
    const raw = target.getItem(TANPURA_PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<TanpuraPrefs>;
    const key =
      typeof parsed.key === 'string' && VALID_KEY_SET.has(parsed.key)
        ? parsed.key
        : DEFAULT_PREFS.key;
    const tuning =
      typeof parsed.tuning === 'string' && VALID_TUNING_MAP.has(parsed.tuning as TanpuraTuningId)
        ? (parsed.tuning as TanpuraTuningId)
        : DEFAULT_PREFS.tuning;
    const volume =
      typeof parsed.volume === 'number' ? clampVolume(parsed.volume) : DEFAULT_PREFS.volume;
    return { key, tuning, volume };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function saveTanpuraPrefs(prefs: TanpuraPrefs, storage?: Storage): void {
  try {
    const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!target) return;
    target.setItem(TANPURA_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private browsing errors gracefully.
  }
}

function setAudioParamSmooth(
  param: AudioParam,
  value: number,
  now: number,
  durationSec: number,
): void {
  if (typeof param.cancelScheduledValues === 'function') {
    param.cancelScheduledValues(now);
  }
  if (typeof param.setValueAtTime === 'function') {
    param.setValueAtTime(param.value, now);
  }
  if (typeof param.linearRampToValueAtTime === 'function') {
    param.linearRampToValueAtTime(value, now + durationSec);
  } else {
    param.value = value;
  }
}

interface TanpuraSession {
  readonly generation: number;
  readonly oscs: OscillatorNode[];
  readonly filter: BiquadFilterNode;
  readonly gain: GainNode;
  fadeTimer: ReturnType<typeof setTimeout> | null;
  cleaned: boolean;
}

export interface TanpuraControllerOptions {
  createAudioContext?: () => AudioContext;
  storage?: Storage;
  onError?: (message: string) => void;
  fadeOutMs?: number;
}

/**
 * Race-free Web Audio API Tanpura drone controller.
 *
 * Fixes Bug #4 & A12:
 * - Per-session oscillator/filter/gain references prevent rapid OFF→ON stop races.
 * - Stops and disconnects every oscillator, filter, and GainNode on cleanup.
 * - Double-start guard disposes any prior session immediately before starting a new one.
 * - Handles `audioCtx.resume()` rejection cleanly with user-friendly error callback.
 * - Includes all 12 chromatic keys (including B = 246.94 Hz), Sa–Pa/Sa–Ma/Sa–Ni tunings,
 *   volume control, and guarded `localStorage` persistence.
 */
export class TanpuraController {
  private readonly createAudioContext: () => AudioContext;
  private readonly storage: Storage | undefined;
  private readonly onError: ((message: string) => void) | undefined;
  private readonly fadeOutMs: number;
  private readonly listeners = new Set<(playing: boolean) => void>();
  private readonly fadingSessions = new Set<TanpuraSession>();

  private audioCtx: AudioContext | null = null;
  private activeSession: TanpuraSession | null = null;
  private generationCounter = 0;
  private prefs: TanpuraPrefs;
  private playing = false;

  constructor(options: TanpuraControllerOptions = {}) {
    this.createAudioContext =
      options.createAudioContext ??
      (() => {
        const AudioCtxCtor =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtxCtor) {
          throw new Error('Web Audio API is not supported in this browser.');
        }
        return new AudioCtxCtor();
      });
    this.storage = options.storage;
    this.onError = options.onError;
    this.fadeOutMs = options.fadeOutMs ?? FADE_OUT_MS;
    this.prefs = loadTanpuraPrefs(this.storage);
  }

  getPrefs(): TanpuraPrefs {
    return { ...this.prefs };
  }

  isPlaying(): boolean {
    return this.playing;
  }

  onStateChange(listener: (playing: boolean) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitState(): void {
    for (const listener of this.listeners) {
      listener(this.playing);
    }
  }

  setKey(key: string): void {
    if (!VALID_KEY_SET.has(key)) return;
    this.prefs = { ...this.prefs, key };
    saveTanpuraPrefs(this.prefs, this.storage);
    this.updateSessionFrequencies();
  }

  setTuning(tuning: TanpuraTuningId): void {
    if (!VALID_TUNING_MAP.has(tuning)) return;
    this.prefs = { ...this.prefs, tuning };
    saveTanpuraPrefs(this.prefs, this.storage);
    this.updateSessionFrequencies();
  }

  setVolume(volume: number): void {
    const clamped = clampVolume(volume);
    this.prefs = { ...this.prefs, volume: clamped };
    saveTanpuraPrefs(this.prefs, this.storage);

    const session = this.activeSession;
    const ctx = this.audioCtx;
    if (session && ctx && this.playing) {
      setAudioParamSmooth(session.gain.gain, clamped * MASTER_GAIN_SCALE, ctx.currentTime, 0.08);
    }
  }

  private updateSessionFrequencies(): void {
    const session = this.activeSession;
    const ctx = this.audioCtx;
    if (!session || !ctx || session.cleaned) return;
    const freqs = computeStringFrequencies(getSaFrequency(this.prefs.key), this.prefs.tuning);
    const now = ctx.currentTime;
    session.oscs.forEach((osc, index) => {
      const freq = freqs[index];
      if (freq !== undefined) {
        setAudioParamSmooth(osc.frequency, freq, now, 0.08);
      }
    });
  }

  private ensureAudioContext(): AudioContext {
    if (!this.audioCtx || this.audioCtx.state === 'closed') {
      this.audioCtx = this.createAudioContext();
    }
    return this.audioCtx;
  }

  private cleanupSession(session: TanpuraSession): void {
    if (session.cleaned) return;
    session.cleaned = true;

    if (session.fadeTimer !== null) {
      clearTimeout(session.fadeTimer);
      session.fadeTimer = null;
    }

    for (const osc of session.oscs) {
      try {
        osc.stop();
      } catch {
        // Oscillator may already be stopped.
      }
      try {
        osc.disconnect();
      } catch {
        // Ignore already-disconnected errors.
      }
    }

    try {
      session.filter.disconnect();
    } catch {
      // Ignore already-disconnected errors.
    }

    try {
      session.gain.disconnect();
    } catch {
      // Ignore already-disconnected errors.
    }
  }

  start(): void {
    // Double-start guard: tear down any existing session immediately so no oscillators leak.
    if (this.activeSession) {
      this.stop({ immediate: true });
    }

    let ctx: AudioContext;
    try {
      ctx = this.ensureAudioContext();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to initialize audio for the Tanpura drone.';
      this.onError?.(msg);
      return;
    }

    const generation = ++this.generationCounter;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 680;
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    const now = ctx.currentTime;
    const targetGain = this.prefs.volume * MASTER_GAIN_SCALE;
    if (typeof gain.gain.setValueAtTime === 'function') {
      gain.gain.setValueAtTime(0.0001, now);
    } else {
      gain.gain.value = 0.0001;
    }
    if (typeof gain.gain.linearRampToValueAtTime === 'function') {
      gain.gain.linearRampToValueAtTime(targetGain, now + 0.45);
    } else {
      gain.gain.value = targetGain;
    }

    filter.connect(gain);
    gain.connect(ctx.destination);

    const freqs = computeStringFrequencies(getSaFrequency(this.prefs.key), this.prefs.tuning);
    const oscs: OscillatorNode[] = [];

    for (let i = 0; i < freqs.length; i += 1) {
      const osc = ctx.createOscillator();
      osc.type = STRING_TYPES[i] ?? 'triangle';
      osc.frequency.value = freqs[i] ?? 138.59;
      if (osc.detune) {
        osc.detune.value = STRING_DETUNE_CENTS[i] ?? 0;
      }
      osc.connect(filter);
      osc.start(now);
      oscs.push(osc);
    }

    const session: TanpuraSession = {
      generation,
      oscs,
      filter,
      gain,
      fadeTimer: null,
      cleaned: false,
    };

    this.activeSession = session;
    this.playing = true;
    this.emitState();

    // Safely handle autoplay-blocked resume() without unhandled rejections or stale state flips.
    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try {
        const resumePromise = ctx.resume();
        if (resumePromise && typeof resumePromise.catch === 'function') {
          resumePromise.catch(() => {
            if (this.activeSession === session) {
              this.stop({ immediate: true });
            } else {
              this.cleanupSession(session);
            }
            this.onError?.(
              'Audio playback was blocked by the browser. Click Tanpura again to enable sound.',
            );
          });
        }
      } catch {
        this.stop({ immediate: true });
        this.onError?.('Audio playback could not be resumed. Please try again.');
      }
    }
  }

  stop(options?: { immediate?: boolean }): void {
    this.generationCounter += 1;
    const session = this.activeSession;
    this.activeSession = null;

    const wasPlaying = this.playing;
    this.playing = false;
    if (wasPlaying) {
      this.emitState();
    }

    if (!session) return;

    if (session.fadeTimer !== null) {
      clearTimeout(session.fadeTimer);
      session.fadeTimer = null;
    }

    if (options?.immediate || !this.audioCtx) {
      this.cleanupSession(session);
      return;
    }

    const now = this.audioCtx.currentTime;
    setAudioParamSmooth(session.gain.gain, 0.0001, now, this.fadeOutMs / 1000);
    this.fadingSessions.add(session);

    // Captures ONLY `session` in closure — never touches `this.activeSession`!
    session.fadeTimer = setTimeout(() => {
      this.fadingSessions.delete(session);
      this.cleanupSession(session);
    }, this.fadeOutMs + CLEANUP_BUFFER_MS);
  }

  toggle(): boolean {
    if (this.playing) {
      this.stop();
      return false;
    }
    this.start();
    return this.playing;
  }

  dispose(): void {
    this.stop({ immediate: true });
    for (const fading of Array.from(this.fadingSessions)) {
      if (fading.fadeTimer !== null) {
        clearTimeout(fading.fadeTimer);
        fading.fadeTimer = null;
      }
      this.cleanupSession(fading);
    }
    this.fadingSessions.clear();
    this.listeners.clear();
    if (
      this.audioCtx &&
      this.audioCtx.state !== 'closed' &&
      typeof this.audioCtx.close === 'function'
    ) {
      try {
        void this.audioCtx.close().catch(() => {
          // Ignore close errors during teardown.
        });
      } catch {
        // Ignore close errors during teardown.
      }
    }
    this.audioCtx = null;
  }
}

export interface BuiltinTanpuraPluginOptions {
  createAudioContext?: () => AudioContext;
  storage?: Storage;
}

export function createBuiltinTanpuraPlugin(
  options: BuiltinTanpuraPluginOptions = {},
): SwarlipiPlugin {
  return {
    id: 'builtin-tanpura',
    version: '2.0.0',
    description: 'Web Audio API Tanpura drone with 12 chromatic keys and Sa–Pa/Sa–Ma/Sa–Ni tunings',
    activate(ctx: PluginContext) {
      const controller = new TanpuraController({
        createAudioContext: options.createAudioContext,
        storage: options.storage,
        onError: (msg) => ctx.toast(msg, 'warning'),
      });

      const unregAudio = ctx.audio.register({
        id: 'tanpura-drone',
        label: 'Tanpura Drone',
        kind: 'drone',
        description: 'Continuous just-intonation Hindustani shruti drone',
        start: () => controller.start(),
        stop: () => controller.stop(),
        isPlaying: () => controller.isPlaying(),
        setVolume: (v) => controller.setVolume(v),
        dispose: () => controller.dispose(),
      });

      const unregCmd = ctx.commands.register({
        id: 'tanpura.toggle',
        label: 'Toggle Tanpura Drone',
        keybinding: 'Alt+T',
        category: 'Audio',
        execute: () => {
          const nowPlaying = controller.toggle();
          const prefs = controller.getPrefs();
          const tuningLabel =
            TANPURA_TUNINGS.find((t) => t.id === prefs.tuning)?.label ?? prefs.tuning;
          ctx.toast(
            nowPlaying ? `Tanpura started (${prefs.key}, ${tuningLabel}).` : 'Tanpura stopped.',
            'info',
          );
        },
      });

      const unregToolbar = ctx.ui.toolbar.register({
        id: 'tanpura-controls',
        group: 'center',
        order: 10,
        render(container) {
          const prefs = controller.getPrefs();

          const dot = el('span', {
            className: 'tanpura-dot',
            attrs: { 'aria-hidden': 'true' },
          });

          const toggleBtn = el('button', {
            id: 'btnTanpura',
            type: 'button',
            className: 'btn btn-header btn-sm',
            title: 'Toggle Tanpura drone (Alt+T)',
            attrs: {
              'aria-pressed': String(controller.isPlaying()),
              'aria-label': 'Toggle Tanpura drone (Alt+T)',
            },
            children: [
              dot,
              svg(
                'svg',
                {
                  viewBox: '0 0 24 24',
                  width: 13,
                  height: 13,
                  fill: 'none',
                  stroke: 'currentColor',
                  'stroke-width': 2,
                  'stroke-linecap': 'round',
                  'stroke-linejoin': 'round',
                  'aria-hidden': 'true',
                  focusable: 'false',
                },
                [
                  svg('path', { d: 'M9 18V5l12-2v13' }),
                  svg('circle', { cx: 6, cy: 18, r: 3 }),
                  svg('circle', { cx: 18, cy: 16, r: 3 }),
                ],
              ),
              'Tanpura',
            ],
            on: {
              click: () => {
                controller.toggle();
              },
            },
          });

          const keySelect = el('select', {
            id: 'tanpuraKey',
            title: 'Tanpura Sa pitch',
            attrs: { 'aria-label': 'Tanpura Sa pitch' },
            children: SA_KEY_OPTIONS.map((opt) =>
              el('option', {
                value: opt.key,
                text: opt.label,
              }),
            ),
            on: {
              change: () => controller.setKey(keySelect.value),
            },
          });
          keySelect.value = prefs.key;

          const tuningSelect = el('select', {
            id: 'tanpuraTuning',
            title: 'Tanpura tuning',
            attrs: { 'aria-label': 'Tanpura tuning' },
            children: TANPURA_TUNINGS.map((tuning) =>
              el('option', {
                value: tuning.id,
                text: tuning.label,
                title: tuning.description,
              }),
            ),
            on: {
              change: () => controller.setTuning(tuningSelect.value as TanpuraTuningId),
            },
          });
          tuningSelect.value = prefs.tuning;

          const volumeInput = el('input', {
            id: 'tanpuraVolume',
            type: 'range',
            className: 'tanpura-volume',
            title: 'Tanpura volume',
            attrs: {
              min: '0',
              max: '1',
              step: '0.05',
              'aria-label': 'Tanpura volume',
            },
            value: String(prefs.volume),
            on: {
              input: () => controller.setVolume(Number.parseFloat(volumeInput.value)),
            },
          });

          const cluster = el('div', {
            className: 'tanpura-control',
            dataset: { playing: String(controller.isPlaying()) },
            attrs: { role: 'group', 'aria-label': 'Tanpura drone controls' },
            children: [toggleBtn, keySelect, tuningSelect, volumeInput],
          });

          const unsub = controller.onStateChange((playing) => {
            cluster.dataset['playing'] = String(playing);
            toggleBtn.setAttribute('aria-pressed', String(playing));
          });

          container.appendChild(cluster);
          return () => {
            unsub();
            cluster.remove();
          };
        },
      });

      return () => {
        unregToolbar();
        unregCmd();
        unregAudio();
        controller.dispose();
      };
    },
  };
}

export const builtinTanpuraPlugin: SwarlipiPlugin = createBuiltinTanpuraPlugin();

import {
  parseDocumentJson,
  serializeDocument,
  type StorageAdapter,
  type StorageLoadResult,
  type StorageSaveResult,
  type SwarlipiDocument,
  type SwarlipiPlugin,
  type TaalRegistry,
  type ValidationResult,
} from '../../core';

export const STORAGE_KEY_V4 = 'swarlipi_studio_v4_doc';
export const LEGACY_STORAGE_KEY_V3 = 'swarlipi_studio_v3_autosave';

export interface LocalStorageAdapterOptions {
  key?: string;
  legacyKey?: string;
  storage?: Storage;
}

/**
 * Safe `localStorage` persistence adapter:
 * - Primary key: `'swarlipi_studio_v4_doc'`
 * - Non-destructive first-boot fallback read from `'swarlipi_studio_v3_autosave'`
 * - Returns honest `{ ok: false, error }` on quota or private-mode errors (fixes A13!)
 */
export class LocalStorageAdapter implements StorageAdapter {
  readonly id = 'local-storage';
  readonly label = 'Browser Local Storage';
  readonly description = 'Saves compositions locally in this browser with v3→v4 migration.';

  private readonly key: string;
  private readonly legacyKey: string;
  private readonly storageOverride?: Storage;

  constructor(options: LocalStorageAdapterOptions = {}) {
    this.key = options.key ?? STORAGE_KEY_V4;
    this.legacyKey = options.legacyKey ?? LEGACY_STORAGE_KEY_V3;
    this.storageOverride = options.storage;
  }

  private getStorage(): Storage | null {
    if (this.storageOverride) {
      return this.storageOverride;
    }
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  }

  isAvailable(): boolean {
    return this.getStorage() !== null;
  }

  load(): StorageLoadResult {
    const storage = this.getStorage();
    if (!storage) {
      return { ok: false, raw: null, error: 'Local storage is unavailable.' };
    }
    try {
      const v4 = storage.getItem(this.key);
      if (v4 !== null) {
        return { ok: true, raw: v4 };
      }
      // Non-destructive fallback read of legacy v3 key (never deletes legacy key automatically).
      const v3 = storage.getItem(this.legacyKey);
      return { ok: true, raw: v3 };
    } catch (err) {
      return {
        ok: false,
        raw: null,
        error: err instanceof Error ? err.message : 'Failed to read local storage.',
      };
    }
  }

  save(_doc: SwarlipiDocument, serialized: string): StorageSaveResult {
    const storage = this.getStorage();
    if (!storage) {
      return { ok: false, error: 'Local storage is unavailable.' };
    }
    try {
      storage.setItem(this.key, serialized);
      return { ok: true };
    } catch (err) {
      const message =
        err instanceof DOMException &&
        (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED')
          ? 'Storage quota exceeded.'
          : err instanceof Error
            ? err.message
            : 'Unable to save locally.';
      return { ok: false, error: message };
    }
  }

  clear(): void {
    const storage = this.getStorage();
    if (!storage) return;
    try {
      storage.removeItem(this.key);
    } catch {
      // Ignore removal errors cleanly.
    }
  }
}

/** Load and strictly validate the persisted document (v4 first, non-destructive v3 fallback). */
export function loadPersistedDocument(
  adapter: LocalStorageAdapter,
  taals: TaalRegistry,
): { result: ValidationResult; migratedFromV3: boolean } | null {
  const loaded = adapter.load();
  if (!loaded.ok || !loaded.raw) {
    return null;
  }

  const parsed = parseDocumentJson(loaded.raw, taals);
  let migratedFromV3 = false;
  if (parsed.ok) {
    try {
      const rawObj = JSON.parse(loaded.raw) as Record<string, unknown>;
      migratedFromV3 = rawObj['schemaVersion'] === undefined || rawObj['schemaVersion'] === 1;
      if (migratedFromV3) {
        adapter.save(parsed.doc, serializeDocument(parsed.doc));
      }
    } catch {
      migratedFromV3 = false;
    }
  }
  return { result: parsed, migratedFromV3 };
}

export interface AutoSaveControllerOptions {
  adapter: LocalStorageAdapter;
  debounceMs?: number;
  settleMs?: number;
  onStatus: (state: 'saved' | 'saving' | 'error', label: string, errorMessage?: string) => void;
}

/**
 * Timer-safe debounced autosave controller.
 * Clears previous timers before scheduling new ones and honestly reports `'Save failed'`
 * when storage throws (fixes Low timer bug & A13!).
 */
export class AutoSaveController {
  private readonly adapter: LocalStorageAdapter;
  private readonly debounceMs: number;
  private readonly settleMs: number;
  private readonly onStatus: AutoSaveControllerOptions['onStatus'];
  private debounceTimer: number | undefined;
  private settleTimer: number | undefined;

  constructor(options: AutoSaveControllerOptions) {
    this.adapter = options.adapter;
    this.debounceMs = options.debounceMs ?? 300;
    this.settleMs = options.settleMs ?? 1200;
    this.onStatus = options.onStatus;
  }

  scheduleSave(doc: SwarlipiDocument): void {
    this.clearDebounce();
    this.clearSettle();
    this.onStatus('saving', 'Saving…');

    this.debounceTimer = window.setTimeout(() => {
      this.debounceTimer = undefined;
      this.saveNow(doc);
    }, this.debounceMs);
  }

  saveNow(doc: SwarlipiDocument): StorageSaveResult {
    this.clearDebounce();
    this.clearSettle();
    const serialized = serializeDocument(doc, false);
    const res = this.adapter.save(doc, serialized);

    if (!res.ok) {
      this.onStatus('error', 'Save failed', res.error);
      return res;
    }

    this.onStatus('saved', 'Saved locally');
    this.settleTimer = window.setTimeout(() => {
      this.settleTimer = undefined;
      this.onStatus('saved', 'Auto-saved');
    }, this.settleMs);
    return res;
  }

  dispose(): void {
    this.clearDebounce();
    this.clearSettle();
  }

  private clearDebounce(): void {
    if (this.debounceTimer !== undefined) {
      window.clearTimeout(this.debounceTimer);
      this.debounceTimer = undefined;
    }
  }

  private clearSettle(): void {
    if (this.settleTimer !== undefined) {
      window.clearTimeout(this.settleTimer);
      this.settleTimer = undefined;
    }
  }
}

/** Built-in storage plugin registering `LocalStorageAdapter` with debounced auto-save. */
export function createBuiltinStoragePlugin(options?: {
  adapter?: LocalStorageAdapter;
  debounceMs?: number;
}): SwarlipiPlugin {
  const adapter = options?.adapter ?? new LocalStorageAdapter();
  return {
    id: 'builtin-storage',
    version: '2.0.0',
    description: 'Provides debounced browser localStorage persistence with v3→v4 migration.',
    activate(ctx) {
      const unregister = ctx.storage.register(adapter, true);
      const autosave = new AutoSaveController({
        adapter,
        debounceMs: options?.debounceMs ?? 300,
        onStatus: (state, message, errorMessage) => {
          ctx.events.emit(
            'storage:status',
            errorMessage ? { state, message, errorMessage } : { state, message },
          );
        },
      });

      const unsubscribe = ctx.store.subscribe((doc) => {
        autosave.scheduleSave(doc);
      });

      return () => {
        unsubscribe();
        autosave.dispose();
        unregister();
      };
    },
  };
}

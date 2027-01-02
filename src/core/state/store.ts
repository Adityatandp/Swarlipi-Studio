import { cloneDocument } from '../model/factory';
import type { SwarlipiDocument } from '../model/types';
import { EventBus } from './events';

export type HistoryMode = 'push' | 'replace' | 'none';

export interface DispatchOptions {
  history?: HistoryMode;
  groupKey?: string;
  debounceMs?: number;
  reason?: string;
}

export type DocumentUpdater = SwarlipiDocument | ((current: SwarlipiDocument) => SwarlipiDocument);

export type StoreListener = (doc: SwarlipiDocument, meta: DispatchMeta) => void;

export interface DispatchMeta {
  historyAction: HistoryMode | 'undo' | 'redo' | 'reset';
  reason: string;
}

export interface DocumentStoreOptions {
  maxHistory?: number;
  defaultDebounceMs?: number;
  events?: EventBus;
}

export interface HistoryInfo {
  index: number;
  length: number;
  maxHistory: number;
  canUndo: boolean;
  canRedo: boolean;
}

const DEFAULT_MAX_HISTORY = 60;
const DEFAULT_GROUP_DEBOUNCE_MS = 800;

interface HistoryEntry {
  snapshot: string;
  doc: SwarlipiDocument;
  groupKey?: string;
  timestamp: number;
}

function toComparableSnapshot(doc: SwarlipiDocument): string {
  return JSON.stringify({
    ...doc,
    meta: {
      ...doc.meta,
      updatedAt: '',
    },
  });
}

/**
 * Immutable document store with capped Undo/Redo history, duplicate-snapshot
 * suppression, and `groupKey` time-window coalescing for smooth metadata and
 * section-title editing (fixes Bugs #3 and #7).
 */
export class DocumentStore {
  private current: SwarlipiDocument;
  private currentSnapshot: string;
  private history: HistoryEntry[] = [];
  private historyIndex = 0;
  private readonly maxHistory: number;
  private readonly defaultDebounceMs: number;
  private readonly listeners = new Set<StoreListener>();
  private readonly events?: EventBus;

  constructor(initialDoc: SwarlipiDocument, options: DocumentStoreOptions = {}) {
    this.maxHistory = Math.max(2, Math.floor(options.maxHistory ?? DEFAULT_MAX_HISTORY));
    this.defaultDebounceMs = Math.max(0, options.defaultDebounceMs ?? DEFAULT_GROUP_DEBOUNCE_MS);
    this.events = options.events;

    const cloned = cloneDocument(initialDoc);
    const snap = toComparableSnapshot(cloned);
    this.current = cloned;
    this.currentSnapshot = snap;
    this.history = [
      {
        snapshot: snap,
        doc: cloneDocument(cloned),
        timestamp: Date.now(),
      },
    ];
    this.historyIndex = 0;
  }

  /** Return a cloned copy of the current document so callers cannot mutate internal state or history. */
  getState(): SwarlipiDocument {
    return cloneDocument(this.current);
  }

  getHistoryInfo(): HistoryInfo {
    return {
      index: this.historyIndex,
      length: this.history.length,
      maxHistory: this.maxHistory,
      canUndo: this.canUndo(),
      canRedo: this.canRedo(),
    };
  }

  canUndo(): boolean {
    return this.historyIndex > 0;
  }

  canRedo(): boolean {
    return this.historyIndex < this.history.length - 1;
  }

  subscribe(listener: StoreListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  dispatch(updaterOrDoc: DocumentUpdater, options: DispatchOptions = {}): SwarlipiDocument {
    const mode: HistoryMode = options.history ?? 'push';
    const reason = options.reason ?? 'update';
    const nextInput =
      typeof updaterOrDoc === 'function' ? updaterOrDoc(cloneDocument(this.current)) : updaterOrDoc;

    const nextDoc = cloneDocument(nextInput);

    if (mode === 'none') {
      this.current = nextDoc;
      this.currentSnapshot = '';
      this.notify({ historyAction: mode, reason });
      return cloneDocument(this.current);
    }

    const nextSnap = toComparableSnapshot(nextDoc);
    const baselineSnap = this.currentSnapshot || this.history[this.historyIndex]?.snapshot || '';

    if (nextSnap === baselineSnap) {
      this.current = cloneDocument(this.history[this.historyIndex]?.doc ?? nextDoc);
      this.currentSnapshot = baselineSnap;
      return cloneDocument(this.current);
    }

    const now = Date.now();
    this.current = nextDoc;
    this.currentSnapshot = nextSnap;

    if (mode === 'push') {
      // Discard redo tail when branching a new edit after Undo.
      if (this.historyIndex < this.history.length - 1) {
        this.history = this.history.slice(0, this.historyIndex + 1);
      }

      const debounceMs = options.debounceMs ?? this.defaultDebounceMs;
      const top = this.history[this.historyIndex];
      const shouldCoalesce =
        Boolean(options.groupKey) &&
        top !== undefined &&
        top.groupKey === options.groupKey &&
        now - top.timestamp <= debounceMs;

      if (shouldCoalesce) {
        this.history[this.historyIndex] = {
          snapshot: nextSnap,
          doc: cloneDocument(nextDoc),
          groupKey: options.groupKey,
          timestamp: now,
        };
      } else {
        this.history.push({
          snapshot: nextSnap,
          doc: cloneDocument(nextDoc),
          groupKey: options.groupKey,
          timestamp: now,
        });
        if (this.history.length > this.maxHistory) {
          const overflow = this.history.length - this.maxHistory;
          this.history.splice(0, overflow);
        }
        this.historyIndex = this.history.length - 1;
      }
    } else if (mode === 'replace') {
      this.history[this.historyIndex] = {
        snapshot: nextSnap,
        doc: cloneDocument(nextDoc),
        groupKey: options.groupKey,
        timestamp: now,
      };
    }

    this.notify({ historyAction: mode, reason });
    return cloneDocument(this.current);
  }

  /**
   * Break any active `groupKey` coalescing window so the next edit with the same
   * key starts a fresh Undo entry (e.g. on input blur).
   */
  flushHistoryGroup(): void {
    const top = this.history[this.historyIndex];
    if (top && top.groupKey !== undefined) {
      this.history[this.historyIndex] = {
        snapshot: top.snapshot,
        doc: top.doc,
        timestamp: 0,
      };
    }
  }

  undo(): boolean {
    if (!this.canUndo()) {
      return false;
    }
    this.historyIndex -= 1;
    const entry = this.history[this.historyIndex];
    if (!entry) {
      return false;
    }
    this.current = cloneDocument(entry.doc);
    this.currentSnapshot = entry.snapshot;
    this.notify({ historyAction: 'undo', reason: 'undo' });
    return true;
  }

  redo(): boolean {
    if (!this.canRedo()) {
      return false;
    }
    this.historyIndex += 1;
    const entry = this.history[this.historyIndex];
    if (!entry) {
      return false;
    }
    this.current = cloneDocument(entry.doc);
    this.currentSnapshot = entry.snapshot;
    this.notify({ historyAction: 'redo', reason: 'redo' });
    return true;
  }

  reset(doc: SwarlipiDocument): void {
    const cloned = cloneDocument(doc);
    const snap = toComparableSnapshot(cloned);
    this.current = cloned;
    this.currentSnapshot = snap;
    this.history = [
      {
        snapshot: snap,
        doc: cloneDocument(cloned),
        timestamp: Date.now(),
      },
    ];
    this.historyIndex = 0;
    this.notify({ historyAction: 'reset', reason: 'reset' });
  }

  private notify(meta: DispatchMeta): void {
    for (const listener of Array.from(this.listeners)) {
      listener(this.current, meta);
    }
    if (this.events) {
      this.events.emit('doc:changed', {
        reason: meta.reason,
        historyAction: meta.historyAction,
      });
      this.events.emit('history:changed', {
        canUndo: this.canUndo(),
        canRedo: this.canRedo(),
        index: this.historyIndex,
        length: this.history.length,
      });
    }
  }
}

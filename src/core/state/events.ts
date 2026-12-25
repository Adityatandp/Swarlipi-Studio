export type EventListener<TPayload = unknown> = (payload: TPayload) => void;

export interface SwarlipiEventMap {
  'doc:changed': {
    reason: string;
    historyAction?: 'push' | 'replace' | 'none' | 'undo' | 'redo' | 'reset';
  };
  'history:changed': { canUndo: boolean; canRedo: boolean; index: number; length: number };
  'taal:changed': { previousId: string; nextId: string; mode?: 'truncate' | 'reflow' };
  'script:changed': { script: 'deva' | 'roman' | 'roman-compact' };
  'cell:focus': { sectionId: string; rowId: string; beatIndex: number; field: 'swaras' | 'lyric' };
  'cell:blur': { sectionId: string; rowId: string; beatIndex: number; field: 'swaras' | 'lyric' };
  toast: { message: string; kind: 'info' | 'success' | 'warning' | 'error' };
  'storage:status': {
    state: 'saved' | 'saving' | 'error' | 'idle';
    message?: string;
    errorMessage?: string;
  };
  'audio:state': { id: string; playing: boolean };
  'plugin:activated': { id: string; version: string };
  'plugin:disposed': { id: string };
  [key: string]: unknown;
}

/**
 * Typed Map-backed publish/subscribe event bus.
 * Supports `on`, `once`, `off`, `emit`, and `clear`.
 */
export class EventBus<TMap extends Record<string, unknown> = SwarlipiEventMap> {
  private readonly listeners = new Map<keyof TMap, Set<EventListener<unknown>>>();

  on<K extends keyof TMap>(event: K, listener: EventListener<TMap[K]>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(listener as EventListener<unknown>);
    return () => {
      this.off(event, listener);
    };
  }

  once<K extends keyof TMap>(event: K, listener: EventListener<TMap[K]>): () => void {
    const wrapper: EventListener<TMap[K]> = (payload) => {
      this.off(event, wrapper);
      listener(payload);
    };
    return this.on(event, wrapper);
  }

  off<K extends keyof TMap>(event: K, listener: EventListener<TMap[K]>): void {
    const set = this.listeners.get(event);
    if (!set) {
      return;
    }
    set.delete(listener as EventListener<unknown>);
    if (set.size === 0) {
      this.listeners.delete(event);
    }
  }

  emit<K extends keyof TMap>(event: K, payload: TMap[K]): void {
    const set = this.listeners.get(event);
    if (!set || set.size === 0) {
      return;
    }
    // Snapshot listeners so unsubscribing inside a handler never skips siblings.
    for (const listener of Array.from(set)) {
      listener(payload);
    }
  }

  clear(event?: keyof TMap): void {
    if (event !== undefined) {
      this.listeners.delete(event);
      return;
    }
    this.listeners.clear();
  }
}

import type { SwarlipiDocument } from '../model/types';

export interface StorageSaveResult {
  ok: boolean;
  error?: string;
}

export interface StorageLoadResult {
  ok: boolean;
  raw: string | null;
  error?: string;
}

export interface StorageAdapter {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  isAvailable?(): boolean;
  load(): Promise<StorageLoadResult> | StorageLoadResult;
  save(doc: SwarlipiDocument, serialized: string): Promise<StorageSaveResult> | StorageSaveResult;
  clear?(): Promise<void> | void;
  readonly metadata?: Record<string, unknown>;
}

/** Map-backed registry for persistence backends (LocalStorage, future IndexedDB/Cloud sync). */
export class StorageRegistry {
  private readonly adapters = new Map<string, StorageAdapter>();
  private activeId: string | undefined;

  register(adapter: StorageAdapter, setAsActive = false): () => void {
    this.adapters.set(adapter.id, adapter);
    if (setAsActive || this.activeId === undefined) {
      this.activeId = adapter.id;
    }
    return () => {
      if (this.adapters.get(adapter.id) === adapter) {
        this.adapters.delete(adapter.id);
        if (this.activeId === adapter.id) {
          const first = this.adapters.keys().next();
          this.activeId = first.done ? undefined : first.value;
        }
      }
    };
  }

  unregister(id: string): boolean {
    const removed = this.adapters.delete(id);
    if (removed && this.activeId === id) {
      const first = this.adapters.keys().next();
      this.activeId = first.done ? undefined : first.value;
    }
    return removed;
  }

  has(id: string): boolean {
    return this.adapters.has(id);
  }

  get(id: string): StorageAdapter | undefined {
    return this.adapters.get(id);
  }

  setActive(id: string): boolean {
    if (!this.adapters.has(id)) {
      return false;
    }
    this.activeId = id;
    return true;
  }

  getActive(): StorageAdapter | undefined {
    return this.activeId ? this.adapters.get(this.activeId) : undefined;
  }

  list(): StorageAdapter[] {
    return Array.from(this.adapters.values());
  }
}

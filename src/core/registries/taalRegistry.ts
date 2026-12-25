import type { TaalDefinition, TaalRef } from '../model/types';

/**
 * Prototype-safe Map-backed registry for built-in and custom taals (fixes Bug A3).
 */
export class TaalRegistry {
  private readonly taals = new Map<string, TaalDefinition>();

  register(taal: TaalDefinition): () => void {
    const entry: TaalDefinition = {
      ...taal,
      vibhags: [...taal.vibhags],
      symbols: { ...taal.symbols },
    };
    if (taal.divisions) entry.divisions = [...taal.divisions];
    if (taal.theka) entry.theka = [...taal.theka];
    if (taal.thekaRoman) entry.thekaRoman = [...taal.thekaRoman];

    this.taals.set(entry.id, entry);
    return () => {
      if (this.taals.get(entry.id) === entry) {
        this.taals.delete(entry.id);
      }
    };
  }

  registerCustom(taal: TaalDefinition): () => void {
    return this.register({ ...taal, builtin: false });
  }

  unregister(id: string): boolean {
    return this.taals.delete(id);
  }

  has(id: string): boolean {
    return this.taals.has(id);
  }

  get(id: string): TaalDefinition | undefined {
    return this.taals.get(id);
  }

  resolve(ref: TaalRef): TaalDefinition | undefined {
    if (ref.custom && ref.custom.beats > 0) {
      return ref.custom;
    }
    return this.taals.get(ref.id);
  }

  list(): TaalDefinition[] {
    return Array.from(this.taals.values());
  }

  listBuiltin(): TaalDefinition[] {
    return this.list().filter((t) => t.builtin !== false);
  }

  listCustom(): TaalDefinition[] {
    return this.list().filter((t) => t.builtin === false);
  }
}

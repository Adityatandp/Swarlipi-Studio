export type SymbolCategory = 'modifier' | 'wrap' | 'ornament' | 'rest' | 'token' | (string & {});

export interface SymbolDescriptor {
  readonly id: string;
  readonly label: string;
  readonly category: SymbolCategory;
  readonly glyph?: string;
  readonly description?: string;
  readonly shortcut?: string;
  readonly metadata?: Record<string, unknown>;
}

/** Map-backed registry for notation modifiers, articulations, ornaments, and tokens. */
export class SymbolRegistry {
  private readonly symbols = new Map<string, SymbolDescriptor>();

  register(descriptor: SymbolDescriptor): () => void {
    this.symbols.set(descriptor.id, descriptor);
    return () => {
      if (this.symbols.get(descriptor.id) === descriptor) {
        this.symbols.delete(descriptor.id);
      }
    };
  }

  unregister(id: string): boolean {
    return this.symbols.delete(id);
  }

  has(id: string): boolean {
    return this.symbols.has(id);
  }

  get(id: string): SymbolDescriptor | undefined {
    return this.symbols.get(id);
  }

  list(): SymbolDescriptor[] {
    return Array.from(this.symbols.values());
  }

  listByCategory(category: SymbolCategory): SymbolDescriptor[] {
    return this.list().filter((s) => s.category === category);
  }
}

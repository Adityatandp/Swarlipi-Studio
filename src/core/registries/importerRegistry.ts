import type { ValidationResult } from '../model/types';

export interface ImporterDescriptor {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  readonly extensions: readonly string[];
  readonly mimeTypes?: readonly string[];
  import(
    input: string | ArrayBuffer,
    context?: Record<string, unknown>,
  ): Promise<ValidationResult> | ValidationResult;
}

/** Map-backed registry for document importers (v1/v2 .swarlipi, future MusicXML/text). */
export class ImporterRegistry {
  private readonly importers = new Map<string, ImporterDescriptor>();

  register(importer: ImporterDescriptor): () => void {
    this.importers.set(importer.id, importer);
    return () => {
      if (this.importers.get(importer.id) === importer) {
        this.importers.delete(importer.id);
      }
    };
  }

  unregister(id: string): boolean {
    return this.importers.delete(id);
  }

  has(id: string): boolean {
    return this.importers.has(id);
  }

  get(id: string): ImporterDescriptor | undefined {
    return this.importers.get(id);
  }

  list(): ImporterDescriptor[] {
    return Array.from(this.importers.values());
  }

  findForExtension(extension: string): ImporterDescriptor | undefined {
    const normalized = extension.trim().toLowerCase().replace(/^\./, '');
    if (!normalized) {
      return undefined;
    }
    for (const importer of this.importers.values()) {
      if (
        importer.extensions.some(
          (ext) => ext.trim().toLowerCase().replace(/^\./, '') === normalized,
        )
      ) {
        return importer;
      }
    }
    return undefined;
  }
}

import type { SwarlipiDocument } from '../model/types';

export interface ExporterDescriptor {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  readonly mimeType?: string;
  readonly extension?: string;
  export(doc: SwarlipiDocument, options?: Record<string, unknown>): Promise<unknown> | unknown;
}

/** Map-backed registry for document exporters (JSON, PDF, print, future MIDI/MusicXML/SVG). */
export class ExporterRegistry {
  private readonly exporters = new Map<string, ExporterDescriptor>();

  register(exporter: ExporterDescriptor): () => void {
    this.exporters.set(exporter.id, exporter);
    return () => {
      if (this.exporters.get(exporter.id) === exporter) {
        this.exporters.delete(exporter.id);
      }
    };
  }

  unregister(id: string): boolean {
    return this.exporters.delete(id);
  }

  has(id: string): boolean {
    return this.exporters.has(id);
  }

  get(id: string): ExporterDescriptor | undefined {
    return this.exporters.get(id);
  }

  list(): ExporterDescriptor[] {
    return Array.from(this.exporters.values());
  }
}

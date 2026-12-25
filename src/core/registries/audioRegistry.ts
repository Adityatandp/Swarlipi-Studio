export type AudioInstrumentKind = 'drone' | 'percussion' | 'melody' | 'synth' | (string & {});

export interface AudioInstrumentDescriptor {
  readonly id: string;
  readonly label: string;
  readonly kind: AudioInstrumentKind;
  readonly description?: string;
  start?(): Promise<void> | void;
  stop?(): void;
  isPlaying?(): boolean;
  setVolume?(volume: number): void;
  dispose?(): void;
  readonly metadata?: Record<string, unknown>;
}

/** Map-backed registry for drones and future playback instruments (tanpura, tabla, synth). */
export class AudioRegistry {
  private readonly instruments = new Map<string, AudioInstrumentDescriptor>();

  register(instrument: AudioInstrumentDescriptor): () => void {
    this.instruments.set(instrument.id, instrument);
    return () => {
      if (this.instruments.get(instrument.id) === instrument) {
        instrument.dispose?.();
        this.instruments.delete(instrument.id);
      }
    };
  }

  unregister(id: string): boolean {
    const existing = this.instruments.get(id);
    if (!existing) {
      return false;
    }
    existing.dispose?.();
    return this.instruments.delete(id);
  }

  has(id: string): boolean {
    return this.instruments.has(id);
  }

  get(id: string): AudioInstrumentDescriptor | undefined {
    return this.instruments.get(id);
  }

  list(): AudioInstrumentDescriptor[] {
    return Array.from(this.instruments.values());
  }

  listByKind(kind: AudioInstrumentKind): AudioInstrumentDescriptor[] {
    return this.list().filter((i) => i.kind === kind);
  }

  disposeAll(): void {
    for (const instrument of this.instruments.values()) {
      instrument.stop?.();
      instrument.dispose?.();
    }
  }
}

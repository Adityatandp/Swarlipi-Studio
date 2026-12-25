import type { MigrationRegistry } from '../io/migrations';
import type { AudioRegistry } from '../registries/audioRegistry';
import type { CommandRegistry } from '../registries/commandRegistry';
import type { ExporterRegistry } from '../registries/exporterRegistry';
import type { ImporterRegistry } from '../registries/importerRegistry';
import type { StorageRegistry } from '../registries/storageRegistry';
import type { SymbolRegistry } from '../registries/symbolRegistry';
import type { TaalRegistry } from '../registries/taalRegistry';
import type { UIExtensionRegistry } from '../registries/uiRegistry';
import type { EventBus } from '../state/events';
import type { DocumentStore } from '../state/store';

export type ToastKind = 'info' | 'success' | 'warning' | 'error';

/** Minimal selection service contract injected by the editor layer (M3). */
export interface SelectionService {
  getActiveCell(): {
    sectionId: string;
    rowId: string;
    beatIndex: number;
    field: 'swaras' | 'lyric';
  } | null;
  focusCell?(sectionId: string, rowId: string, beatIndex: number, field: 'swaras' | 'lyric'): void;
  clearSelection?(): void;
}

export type PluginCleanup = () => void;

export interface PluginContext {
  readonly store: DocumentStore;
  readonly selection?: SelectionService;
  readonly events: EventBus;
  readonly commands: CommandRegistry;
  readonly symbols: SymbolRegistry;
  readonly taals: TaalRegistry;
  readonly exporters: ExporterRegistry;
  readonly importers: ImporterRegistry;
  readonly audio: AudioRegistry;
  readonly storage: StorageRegistry;
  readonly ui: UIExtensionRegistry;
  readonly migrations: MigrationRegistry;
  toast(message: string, kind?: ToastKind): void;
}

export interface SwarlipiPlugin {
  readonly id: string;
  readonly version: string;
  readonly description?: string;
  activate(ctx: PluginContext): void | PluginCleanup;
}

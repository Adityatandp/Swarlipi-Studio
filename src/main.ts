import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/noto-sans-devanagari/devanagari-400.css';
import '@fontsource/noto-sans-devanagari/devanagari-500.css';
import '@fontsource/noto-sans-devanagari/devanagari-600.css';
import '@fontsource/noto-sans-devanagari/devanagari-700.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/notation.css';
import './styles/print.css';

import {
  AudioRegistry,
  CommandRegistry,
  createBlankDocument,
  createDefaultMigrationRegistry,
  DocumentStore,
  EventBus,
  ExporterRegistry,
  ImporterRegistry,
  PluginManager,
  StorageRegistry,
  SymbolRegistry,
  TaalRegistry,
  transliterateDocument,
  UIExtensionRegistry,
  type PluginContext,
  type ScriptMode,
  type SwarlipiPlugin,
} from './core';
import { CellController } from './editor/cellController';
import { GridView, resolveActiveTaal } from './editor/gridView';
import { EditorSelectionService } from './editor/selection';
import { createBuiltinFileIoPlugin } from './plugins/builtin-file-io';
import { createBuiltinNotationPlugin } from './plugins/builtin-notation';
import { createBuiltinPdfPlugin } from './plugins/builtin-pdf';
import {
  createBuiltinStoragePlugin,
  loadPersistedDocument,
  LocalStorageAdapter,
} from './plugins/builtin-storage';
import { builtinTaalsPlugin } from './plugins/builtin-taals';
import { createBuiltinTanpuraPlugin } from './plugins/builtin-tanpura';
import { el } from './ui/dom';
import { StudioHeader } from './ui/header';
import { initInstallPrompt } from './ui/installPrompt';
import { KeypadDock } from './ui/keypad';
import { MetadataBar } from './ui/metadataBar';
import { ModalManager } from './ui/modal';
import { attachGlobalShortcuts, openShortcutsModal } from './ui/shortcuts';
import { ToastManager } from './ui/toast';

export interface StudioApp {
  readonly context: PluginContext;
  readonly plugins: PluginManager;
  readonly store: DocumentStore;
  readonly selection: EditorSelectionService;
  readonly cellController: CellController;
  readonly header: StudioHeader;
  readonly metadataBar: MetadataBar;
  readonly gridView: GridView;
  readonly keypad: KeypadDock;
  readonly modal: ModalManager;
  readonly toast: ToastManager;
  registerPlugin(plugin: SwarlipiPlugin): void;
  dispose(): void;
}

const NON_GRID_RERENDER_REASONS = new Set([
  'cell:input',
  'cell:commit',
  'cell:modify',
  'section:title',
]);

/**
 * Bootstrap Swarlipi Studio onto `root`.
 *
 * Toolbar extension slot IDs (for M4 plugins via `ctx.ui.toolbar.register`):
 * - `group: 'left'`   → `#header-slot-left`
 * - `group: 'center'` → `#header-slot-center` (recommended for `builtin-tanpura`)
 * - `group: 'right'`  → `#header-slot-right`  (recommended for `builtin-file-io`, `builtin-pdf`)
 */
export function createStudioApp(
  root: HTMLElement,
  options?: {
    storage?: Storage;
    autosaveDebounceMs?: number;
    extraPlugins?: readonly SwarlipiPlugin[];
  },
): StudioApp {
  const events = new EventBus();
  const commands = new CommandRegistry();
  const symbols = new SymbolRegistry();
  const taals = new TaalRegistry();
  const exporters = new ExporterRegistry();
  const importers = new ImporterRegistry();
  const audio = new AudioRegistry();
  const storage = new StorageRegistry();
  const ui = new UIExtensionRegistry();
  const migrations = createDefaultMigrationRegistry();
  const plugins = new PluginManager();

  const toastManager = new ToastManager();
  const modalManager = new ModalManager(document.body);
  const selection = new EditorSelectionService();
  const storageAdapter = new LocalStorageAdapter({ storage: options?.storage });

  const toast = (message: string, kind: 'info' | 'success' | 'warning' | 'error' = 'info') => {
    toastManager.show(message, kind);
  };

  // Seed canonical built-in taals first so validation & migration know all 14 taals.
  const seedCtx: PluginContext = {
    store: new DocumentStore(createBlankDocument(), { events }),
    selection,
    events,
    commands,
    symbols,
    taals,
    exporters,
    importers,
    audio,
    storage,
    ui,
    migrations,
    toast,
  };
  plugins.register(builtinTaalsPlugin);
  plugins.activate('builtin-taals', seedCtx);

  // Load persisted v4 document (or migrate non-destructively from legacy v3).
  const persisted = loadPersistedDocument(storageAdapter, taals);
  const initialDoc =
    persisted && persisted.result.ok
      ? persisted.result.doc
      : createBlankDocument({
          taal: { id: 'teentaal' },
          beatCount: taals.get('teentaal')?.beats ?? 16,
        });

  const store = new DocumentStore(initialDoc, { events });

  let cellControllerRef: CellController | null = null;

  const ctx: PluginContext = {
    store,
    selection,
    events,
    commands,
    symbols,
    taals,
    exporters,
    importers,
    audio,
    storage,
    ui,
    migrations,
    toast,
  };

  const handleUndo = () => {
    // Commit any dirty uncommitted typing first so toolbar Undo & Ctrl+Z stay predictable (fixes A11).
    cellControllerRef?.commitDirtyCell();
    if (store.undo()) {
      toast('Undid last change.', 'info');
    }
  };

  const handleRedo = () => {
    cellControllerRef?.commitDirtyCell();
    if (store.redo()) {
      toast('Redid change.', 'info');
    }
  };

  const handleScriptChange = (script: ScriptMode) => {
    cellControllerRef?.commitDirtyCell();
    const current = store.getState();
    if (current.script === script) {
      return;
    }
    const transliterated = transliterateDocument(current, script);
    store.dispatch(transliterated, { history: 'push', reason: 'script:change' });
    events.emit('script:changed', { script });
    const label =
      script === 'deva'
        ? 'Devanagari (सा रे ग)'
        : script === 'roman'
          ? 'Roman Full (Sa Re Ga)'
          : 'Roman Compact (S R G)';
    toast(`Switched notation script to ${label}.`, 'success');
  };

  const handleNewSheet = async () => {
    cellControllerRef?.commitDirtyCell();
    const confirmed = await modalManager.confirm({
      title: 'Start New Composition?',
      message:
        'This will replace the current sheet with a blank composition in the active taal. Save a .swarlipi backup first if you need to keep your work.',
      confirmLabel: 'Create New Sheet',
      cancelLabel: 'Cancel',
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    const activeTaal = resolveActiveTaal(store.getState(), taals);
    const blank = createBlankDocument({
      taal: { id: activeTaal.id },
      beatCount: activeTaal.beats,
      script: store.getState().script,
    });
    store.reset(blank);
    toast(`Started new blank sheet in ${activeTaal.name}.`, 'success');
  };

  const header = new StudioHeader({
    ui,
    onScriptChange: handleScriptChange,
    onUndo: handleUndo,
    onRedo: handleRedo,
    onNewSheet: () => void handleNewSheet(),
    onOpenShortcuts: () => openShortcutsModal(modalManager, commands),
  });

  let sheetRoot: HTMLElement | null = null;
  const cellController = new CellController({
    store,
    selection,
    toast,
    getRoot: () => sheetRoot,
  });
  cellControllerRef = cellController;

  const metadataBar = new MetadataBar({
    store,
    taals,
    modal: modalManager,
    toast,
    cellController,
  });

  const gridView = new GridView({
    store,
    taals,
    cellController,
    toast,
    onConfirmDeleteSection: (sectionTitle) =>
      modalManager.confirm({
        title: 'Delete Section?',
        message: `Remove "${sectionTitle}" and all of its lines? You can undo this immediately with Ctrl+Z.`,
        confirmLabel: 'Delete Section',
        cancelLabel: 'Cancel',
        danger: true,
      }),
  });

  const keypad = new KeypadDock({
    selection,
    cellController,
    ui,
    getScript: () => store.getState().script,
  });

  const sheetPaper = el('article', {
    className: 'sheet-paper',
    children: [
      metadataBar.element,
      gridView.pinnedTopElement,
      metadataBar.compositionHeaderElement,
      gridView.element,
    ],
  });
  sheetRoot = sheetPaper;

  const main = el('main', {
    className: 'sheet-workspace',
    children: [sheetPaper],
  });

  const shell = el('div', {
    className: 'app-shell',
    children: [header.element, main, keypad.element],
  });

  root.replaceChildren(shell);
  toastManager.mount(document.body);

  // Activate core built-in plugins (notation + local storage).
  plugins.register(
    createBuiltinNotationPlugin({
      getCellController: () => cellController,
    }),
  );
  plugins.activate('builtin-notation', ctx);

  plugins.register(
    createBuiltinStoragePlugin({
      adapter: storageAdapter,
      debounceMs: options?.autosaveDebounceMs,
    }),
  );
  plugins.activate('builtin-storage', ctx);

  plugins.register(
    createBuiltinTanpuraPlugin({
      storage: options?.storage,
    }),
  );
  plugins.activate('builtin-tanpura', ctx);

  plugins.register(
    createBuiltinFileIoPlugin({
      onBeforeSave: () => cellController.commitDirtyCell(),
      onBeforeOpen: () => cellController.commitDirtyCell(),
      confirmReplace: (currentTitle, nextTitle) =>
        modalManager.confirm({
          title: 'Replace Current Composition?',
          message: `Open "${nextTitle}" and replace "${currentTitle}"? Save a .swarlipi backup first if you need to keep your current work.`,
          confirmLabel: 'Open File',
          cancelLabel: 'Cancel',
        }),
    }),
  );
  plugins.activate('builtin-file-io', ctx);

  plugins.register(
    createBuiltinPdfPlugin({
      onBeforeExport: () => cellController.commitDirtyCell(),
      getSheetElement: () => sheetPaper,
      openModal: (opts) => modalManager.open(opts),
    }),
  );
  plugins.activate('builtin-pdf', ctx);

  if (options?.extraPlugins) {
    for (const plugin of options.extraPlugins) {
      plugins.register(plugin);
      plugins.activate(plugin.id, ctx);
    }
  }

  header.mountPluginSlots();
  keypad.mountPluginSlots();

  // Bind storage status badge & toast events
  const unsubStorage = events.on('storage:status', (payload) => {
    const label =
      payload.message ??
      (payload.state === 'error'
        ? 'Save failed'
        : payload.state === 'saving'
          ? 'Saving…'
          : 'Auto-saved');
    header.setStatus(
      payload.state,
      label,
      payload.state === 'error' ? (payload.errorMessage ?? payload.message) : undefined,
    );
  });

  const unsubToast = events.on('toast', (payload) => {
    toast(payload.message, payload.kind);
  });

  // Initial render
  const renderAll = (doc = store.getState()) => {
    header.setScript(doc.script);
    header.setHistoryState(store.canUndo(), store.canRedo());
    metadataBar.syncFromDocument(doc);
    keypad.renderSwaras(doc.script);
    gridView.render(doc);
  };

  renderAll(store.getState());

  if (persisted && !persisted.result.ok) {
    toast('Saved browser data was unreadable and ignored. Started a fresh composition.', 'warning');
  } else if (persisted?.migratedFromV3) {
    toast('Migrated your saved composition from v3 to the new Swarlipi format.', 'success');
  }

  const unsubStore = store.subscribe((doc, meta) => {
    header.setScript(doc.script);
    header.setHistoryState(store.canUndo(), store.canRedo());
    const forceMetaSync =
      meta.historyAction === 'undo' ||
      meta.historyAction === 'redo' ||
      meta.historyAction === 'reset' ||
      meta.reason === 'script:change';
    metadataBar.syncFromDocument(doc, forceMetaSync);

    const isMetaEdit = meta.reason.startsWith('meta:');
    if (meta.reason === 'pref:legend') {
      gridView.setLegendVisible(doc.preferences?.showNotationLegend !== false);
      return;
    }
    const shouldSkipGridRender = isMetaEdit || NON_GRID_RERENDER_REASONS.has(meta.reason);

    if (
      meta.reason === 'script:change' ||
      meta.historyAction === 'undo' ||
      meta.historyAction === 'redo' ||
      meta.historyAction === 'reset'
    ) {
      keypad.renderSwaras(doc.script);
    }

    if (!shouldSkipGridRender) {
      gridView.render(doc);
    }
  });

  const detachShortcuts = attachGlobalShortcuts({
    commands,
    cellController,
    modal: modalManager,
    onUndo: handleUndo,
    onRedo: handleRedo,
  });

  // Keep the keypad/symbols dock floating directly above the mobile soft keyboard.
  const vv = typeof window !== 'undefined' ? window.visualViewport : null;
  const syncKeyboardOffset = () => {
    if (!vv) return;
    const offset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    document.documentElement.style.setProperty('--keyboard-offset', `${offset}px`);
    document.documentElement.dataset['keyboardOpen'] = offset > 80 ? 'true' : 'false';
  };
  if (vv) {
    vv.addEventListener('resize', syncKeyboardOffset);
    vv.addEventListener('scroll', syncKeyboardOffset);
    syncKeyboardOffset();
  }

  return {
    context: ctx,
    plugins,
    store,
    selection,
    cellController,
    header,
    metadataBar,
    gridView,
    keypad,
    modal: modalManager,
    toast: toastManager,
    registerPlugin(plugin: SwarlipiPlugin) {
      plugins.register(plugin);
      plugins.activate(plugin.id, ctx);
      header.mountPluginSlots();
      keypad.mountPluginSlots();
      metadataBar.populateTaalOptions();
    },
    dispose() {
      if (vv) {
        vv.removeEventListener('resize', syncKeyboardOffset);
        vv.removeEventListener('scroll', syncKeyboardOffset);
      }
      document.documentElement.style.removeProperty('--keyboard-offset');
      delete document.documentElement.dataset['keyboardOpen'];
      detachShortcuts();
      unsubStore();
      unsubStorage();
      unsubToast();
      plugins.disposeAll(ctx);
      header.dispose();
      keypad.dispose();
      gridView.dispose();
      selection.dispose();
      modalManager.dispose();
      toastManager.dispose();
    },
  };
}

function registerServiceWorker(toast: ToastManager): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) {
    return;
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((registration) => {
        const promptReload = (worker: ServiceWorker) => {
          toast.show('Update available — Reload for the latest version.', {
            kind: 'info',
            durationMs: 0,
            action: {
              label: 'Reload',
              onClick: () => {
                let reloaded = false;
                const doReload = () => {
                  if (reloaded) return;
                  reloaded = true;
                  window.location.reload();
                };
                navigator.serviceWorker.addEventListener('controllerchange', doReload, {
                  once: true,
                });
                worker.postMessage({ type: 'SKIP_WAITING' });
                setTimeout(doReload, 1500);
              },
            },
          });
        };

        if (registration.waiting && navigator.serviceWorker.controller) {
          promptReload(registration.waiting);
        }

        registration.addEventListener('updatefound', () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              promptReload(installing);
            }
          });
        });
      })
      .catch(() => {
        // Ignore SW registration failures in private/unsupported environments.
      });
  });
}

// Only auto-mount when running inside the real app DOM (keeps imports clean in unit/jsdom tests).
const root = document.getElementById('app');
if (root) {
  const app = createStudioApp(root);
  registerServiceWorker(app.toast);
  initInstallPrompt();
}

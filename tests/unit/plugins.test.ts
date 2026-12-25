import { describe, expect, it, vi } from 'vitest';
import {
  AudioRegistry,
  CommandRegistry,
  DocumentStore,
  EventBus,
  ExporterRegistry,
  ImporterRegistry,
  MigrationRegistry,
  PluginManager,
  StorageRegistry,
  SymbolRegistry,
  TaalRegistry,
  UIExtensionRegistry,
  createBlankDocument,
} from '../../src/core';
import type { PluginContext, SwarlipiPlugin } from '../../src/core';

function createContext(): PluginContext {
  const events = new EventBus();
  return {
    store: new DocumentStore(createBlankDocument(), { events }),
    events,
    commands: new CommandRegistry(),
    symbols: new SymbolRegistry(),
    taals: new TaalRegistry(),
    exporters: new ExporterRegistry(),
    importers: new ImporterRegistry(),
    audio: new AudioRegistry(),
    storage: new StorageRegistry(),
    ui: new UIExtensionRegistry(),
    migrations: new MigrationRegistry(),
    toast: vi.fn(),
  };
}

describe('Plugin Kernel & 8 Map-backed Registries', () => {
  it('activates plugins idempotently and calls cleanup callbacks on dispose in reverse order', () => {
    const ctx = createContext();
    const pm = new PluginManager();
    const order: string[] = [];

    const pluginA: SwarlipiPlugin = {
      id: 'plugin-a',
      version: '1.0.0',
      activate(c) {
        order.push('activate-a');
        const unreg = c.commands.register({
          id: 'test.cmd',
          label: 'Test Command',
          execute: () => 42,
        });
        return () => {
          unreg();
          order.push('dispose-a');
        };
      },
    };

    const pluginB: SwarlipiPlugin = {
      id: 'plugin-b',
      version: '1.0.0',
      activate() {
        order.push('activate-b');
        return () => {
          order.push('dispose-b');
        };
      },
    };

    const activated: string[] = [];
    const disposed: string[] = [];
    ctx.events.on('plugin:activated', (e) => activated.push(e.id));
    ctx.events.on('plugin:disposed', (e) => disposed.push(e.id));

    pm.register(pluginA);
    pm.register(pluginB);
    expect(() => pm.register(pluginA)).toThrow(/already registered/);

    pm.activateAll(ctx);
    // Idempotent second activation does nothing.
    pm.activate('plugin-a', ctx);
    expect(order).toEqual(['activate-a', 'activate-b']);
    expect(pm.isActive('plugin-a')).toBe(true);
    expect(ctx.commands.execute('test.cmd')).toBe(42);
    expect(activated).toEqual(['plugin-a', 'plugin-b']);

    pm.disposeAll(ctx);
    expect(order).toEqual(['activate-a', 'activate-b', 'dispose-b', 'dispose-a']);
    expect(ctx.commands.has('test.cmd')).toBe(false);
    expect(disposed).toEqual(['plugin-b', 'plugin-a']);
  });

  it('guards all registries against prototype keys (toString, __proto__, constructor)', () => {
    const ctx = createContext();
    for (const key of ['toString', '__proto__', 'constructor', 'hasOwnProperty']) {
      expect(ctx.taals.has(key)).toBe(false);
      expect(ctx.taals.get(key)).toBeUndefined();
      expect(ctx.symbols.has(key)).toBe(false);
      expect(ctx.commands.has(key)).toBe(false);
      expect(ctx.exporters.has(key)).toBe(false);
      expect(ctx.importers.has(key)).toBe(false);
      expect(ctx.audio.has(key)).toBe(false);
      expect(ctx.storage.has(key)).toBe(false);
      expect(ctx.ui.toolbar.has(key)).toBe(false);
    }
  });

  it('supports specialized behaviors across all 8 registries', () => {
    const ctx = createContext();

    // SymbolRegistry
    ctx.symbols.register({ id: 'andolan', label: 'Andolan', category: 'ornament', glyph: '~' });
    expect(ctx.symbols.listByCategory('ornament')).toHaveLength(1);

    // CommandRegistry when-guard & keybinding lookup
    let allowed = false;
    ctx.commands.register({
      id: 'tanpura.toggle',
      label: 'Toggle Tanpura',
      keybinding: 'Alt+T',
      when: () => allowed,
      execute: () => 'toggled',
    });
    expect(ctx.commands.findByKeybinding('alt+t')?.id).toBe('tanpura.toggle');
    expect(ctx.commands.execute('tanpura.toggle')).toBeUndefined();
    allowed = true;
    expect(ctx.commands.execute('tanpura.toggle')).toBe('toggled');

    // ImporterRegistry extension lookup
    ctx.importers.register({
      id: 'swarlipi-json',
      label: 'Swarlipi File',
      extensions: ['.swarlipi', 'json'],
      import: () => ({ ok: false, error: 'noop' }),
    });
    expect(ctx.importers.findForExtension('SWARLIPI')?.id).toBe('swarlipi-json');
    expect(ctx.importers.findForExtension('.json')?.id).toBe('swarlipi-json');
    expect(ctx.importers.findForExtension('xml')).toBeUndefined();

    // ExporterRegistry
    ctx.exporters.register({ id: 'pdf', label: 'PDF', export: () => 'bytes' });
    expect(ctx.exporters.get('pdf')?.label).toBe('PDF');

    // AudioRegistry disposeAll
    const stop = vi.fn();
    const dispose = vi.fn();
    ctx.audio.register({ id: 'tanpura', label: 'Tanpura', kind: 'drone', stop, dispose });
    expect(ctx.audio.listByKind('drone')).toHaveLength(1);
    ctx.audio.disposeAll();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(dispose).toHaveBeenCalledTimes(1);

    // StorageRegistry active tracking & unregister fallback
    const unregLocal = ctx.storage.register({
      id: 'local',
      label: 'LocalStorage',
      load: () => ({ ok: true, raw: null }),
      save: () => ({ ok: true }),
    });
    ctx.storage.register(
      {
        id: 'memory',
        label: 'Memory',
        load: () => ({ ok: true, raw: null }),
        save: () => ({ ok: true }),
      },
      true,
    );
    expect(ctx.storage.getActive()?.id).toBe('memory');
    ctx.storage.unregister('memory');
    expect(ctx.storage.getActive()?.id).toBe('local');
    unregLocal();
    expect(ctx.storage.getActive()).toBeUndefined();

    // UIExtensionRegistry ordering
    ctx.ui.toolbar.register({ id: 'second', order: 20, render: () => {} });
    ctx.ui.toolbar.register({ id: 'first', order: 5, render: () => {} });
    expect(ctx.ui.toolbar.list().map((i) => i.id)).toEqual(['first', 'second']);
  });
});

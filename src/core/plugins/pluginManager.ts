import type { PluginCleanup, PluginContext, SwarlipiPlugin } from './types';

interface RegisteredPlugin {
  plugin: SwarlipiPlugin;
  activated: boolean;
  cleanup?: PluginCleanup;
}

/**
 * Map-backed plugin manager supporting registration, idempotent activation,
 * safe disposal (calling returned cleanup callbacks), and clean introspection.
 */
export class PluginManager {
  private readonly plugins = new Map<string, RegisteredPlugin>();

  register(plugin: SwarlipiPlugin): () => void {
    if (!plugin.id.trim()) {
      throw new Error('Plugin id must be a non-empty string.');
    }
    if (this.plugins.has(plugin.id)) {
      throw new Error(`Plugin "${plugin.id}" is already registered.`);
    }
    this.plugins.set(plugin.id, { plugin, activated: false });
    return () => {
      this.dispose(plugin.id);
      this.plugins.delete(plugin.id);
    };
  }

  has(id: string): boolean {
    return this.plugins.has(id);
  }

  isActive(id: string): boolean {
    return this.plugins.get(id)?.activated ?? false;
  }

  list(): Array<{ id: string; version: string; description?: string; active: boolean }> {
    return Array.from(this.plugins.values()).map((entry) => ({
      id: entry.plugin.id,
      version: entry.plugin.version,
      description: entry.plugin.description,
      active: entry.activated,
    }));
  }

  activate(id: string, ctx: PluginContext): void {
    const entry = this.plugins.get(id);
    if (!entry) {
      throw new Error(`Plugin "${id}" is not registered.`);
    }
    if (entry.activated) {
      return;
    }
    const maybeCleanup = entry.plugin.activate(ctx);
    entry.activated = true;
    entry.cleanup = typeof maybeCleanup === 'function' ? maybeCleanup : undefined;
    ctx.events.emit('plugin:activated', { id: entry.plugin.id, version: entry.plugin.version });
  }

  activateAll(ctx: PluginContext): void {
    for (const id of this.plugins.keys()) {
      this.activate(id, ctx);
    }
  }

  dispose(id: string, ctx?: Pick<PluginContext, 'events'>): boolean {
    const entry = this.plugins.get(id);
    if (!entry) {
      return false;
    }
    if (!entry.activated) {
      return false;
    }
    try {
      entry.cleanup?.();
    } finally {
      entry.cleanup = undefined;
      entry.activated = false;
      ctx?.events.emit('plugin:disposed', { id: entry.plugin.id });
    }
    return true;
  }

  disposeAll(ctx?: Pick<PluginContext, 'events'>): void {
    // Dispose in reverse registration order to unwind dependencies cleanly.
    const ids = Array.from(this.plugins.keys()).reverse();
    for (const id of ids) {
      this.dispose(id, ctx);
    }
  }
}

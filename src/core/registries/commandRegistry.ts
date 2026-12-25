export interface CommandDescriptor {
  readonly id: string;
  readonly label: string;
  readonly category?: string;
  readonly description?: string;
  readonly keybinding?: string;
  readonly when?: () => boolean;
  execute(...args: unknown[]): unknown;
}

/** Map-backed command registry powering toolbars, shortcuts, and future command palettes. */
export class CommandRegistry {
  private readonly commands = new Map<string, CommandDescriptor>();

  register(command: CommandDescriptor): () => void {
    this.commands.set(command.id, command);
    return () => {
      if (this.commands.get(command.id) === command) {
        this.commands.delete(command.id);
      }
    };
  }

  unregister(id: string): boolean {
    return this.commands.delete(id);
  }

  has(id: string): boolean {
    return this.commands.has(id);
  }

  get(id: string): CommandDescriptor | undefined {
    return this.commands.get(id);
  }

  list(): CommandDescriptor[] {
    return Array.from(this.commands.values());
  }

  findByKeybinding(chord: string): CommandDescriptor | undefined {
    const normalized = chord.trim().toLowerCase();
    for (const cmd of this.commands.values()) {
      if (cmd.keybinding && cmd.keybinding.trim().toLowerCase() === normalized) {
        return cmd;
      }
    }
    return undefined;
  }

  execute(id: string, ...args: unknown[]): unknown {
    const cmd = this.commands.get(id);
    if (!cmd) {
      throw new Error(`Command "${id}" is not registered.`);
    }
    if (cmd.when && !cmd.when()) {
      return undefined;
    }
    return cmd.execute(...args);
  }
}

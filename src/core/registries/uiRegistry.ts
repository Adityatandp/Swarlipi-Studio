export interface UISlotEntry {
  readonly id: string;
  readonly label?: string;
  readonly order?: number;
}

export interface ToolbarSlotItem extends UISlotEntry {
  readonly group?: 'left' | 'center' | 'right' | (string & {});
  render(container: HTMLElement): void | (() => void);
}

export interface KeypadSlotItem extends UISlotEntry {
  readonly row?: 'swaras' | 'modifiers' | 'ornaments' | 'actions' | (string & {});
  render(container: HTMLElement): void | (() => void);
}

export interface PanelSlotItem extends UISlotEntry {
  readonly title: string;
  render(container: HTMLElement): void | (() => void);
}

export interface ModalSlotItem extends UISlotEntry {
  readonly title: string;
  render(container: HTMLElement): void | (() => void);
}

export interface ThemeDescriptor extends UISlotEntry {
  readonly label: string;
  readonly tokens: Readonly<Record<string, string>>;
}

/** Prototype-safe typed slot registry used by `UIExtensionRegistry`. */
export class SlotRegistry<T extends UISlotEntry> {
  private readonly items = new Map<string, T>();

  register(item: T): () => void {
    this.items.set(item.id, item);
    return () => {
      if (this.items.get(item.id) === item) {
        this.items.delete(item.id);
      }
    };
  }

  unregister(id: string): boolean {
    return this.items.delete(id);
  }

  has(id: string): boolean {
    return this.items.has(id);
  }

  get(id: string): T | undefined {
    return this.items.get(id);
  }

  list(): T[] {
    return Array.from(this.items.values()).sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
  }
}

/**
 * UI extension registry exposing toolbar, keypad, panel, modal, and theme slots
 * so future plugins can add UI surfaces without modifying core layout code.
 */
export class UIExtensionRegistry {
  readonly toolbar = new SlotRegistry<ToolbarSlotItem>();
  readonly keypad = new SlotRegistry<KeypadSlotItem>();
  readonly panels = new SlotRegistry<PanelSlotItem>();
  readonly modals = new SlotRegistry<ModalSlotItem>();
  readonly themes = new SlotRegistry<ThemeDescriptor>();
}

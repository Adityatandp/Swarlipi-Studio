import { el } from './dom';
import { icon } from './icons';

export interface ModalAction {
  label: string;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  closeOnClick?: boolean;
  onClick?: () => void;
}

export interface OpenModalOptions {
  id?: string;
  title: string;
  body: Node | string;
  actions?: readonly ModalAction[];
  onClose?: () => void;
  closeOnBackdrop?: boolean;
  closeOnEscape?: boolean;
  initialFocus?: HTMLElement | null;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

let titleIdCounter = 0;

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selector = [
    'button:not([disabled])',
    '[href]',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(', ');
  return Array.from(container.querySelectorAll<HTMLElement>(selector)).filter(
    (node) => !node.hidden && node.getAttribute('aria-hidden') !== 'true',
  );
}

/**
 * Accessible modal dialog manager:
 * - `role="dialog"`, `aria-modal="true"`, `aria-labelledby`
 * - Focus trap (`Tab` / `Shift+Tab`) & focus restoration on close
 * - `Escape` dismiss & backdrop click close
 */
export class ModalManager {
  private readonly host: HTMLElement;
  private activeBackdrop: HTMLElement | null = null;
  private activeDialog: HTMLElement | null = null;
  private previousFocus: HTMLElement | null = null;
  private activeOnClose: (() => void) | undefined;
  private closeOnEscape = true;
  private readonly handleKeydownBound: (event: KeyboardEvent) => void;

  constructor(host: HTMLElement = document.body) {
    this.host = host;
    this.handleKeydownBound = (event) => this.onKeydown(event);
  }

  isOpen(): boolean {
    return this.activeBackdrop !== null;
  }

  open(options: OpenModalOptions): () => void {
    // Close any previously open dialog cleanly before opening a new one.
    if (this.activeBackdrop) {
      this.close();
    }

    const active = document.activeElement;
    this.previousFocus = active instanceof HTMLElement ? active : null;
    this.activeOnClose = options.onClose;
    this.closeOnEscape = options.closeOnEscape ?? true;
    const allowBackdropClose = options.closeOnBackdrop ?? true;

    titleIdCounter += 1;
    const titleId = `swarlipi-modal-title-${titleIdCounter}`;

    const header = el('div', {
      className: 'modal-header',
      children: [
        el('h2', { id: titleId, className: 'modal-title', text: options.title }),
        el('button', {
          type: 'button',
          className: 'btn btn-ghost btn-icon',
          attrs: { 'aria-label': 'Close dialog' },
          on: { click: () => this.close() },
          children: [icon('close', { size: 16 })],
        }),
      ],
    });

    const body = el('div', {
      className: 'modal-body',
      children: [typeof options.body === 'string' ? el('p', { text: options.body }) : options.body],
    });

    const footerChildren: HTMLElement[] = [];
    if (options.actions && options.actions.length > 0) {
      for (const action of options.actions) {
        const variant = action.variant ?? 'secondary';
        const btn = el('button', {
          type: 'button',
          className: `btn btn-${variant}`,
          text: action.label,
          on: {
            click: () => {
              const shouldClose = action.closeOnClick ?? true;
              action.onClick?.();
              if (shouldClose) {
                this.close();
              }
            },
          },
        });
        footerChildren.push(btn);
      }
    }

    const dialog = el('div', {
      id: options.id,
      className: 'modal-dialog',
      attrs: {
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': titleId,
        tabindex: -1,
      },
      children: [
        header,
        body,
        footerChildren.length > 0
          ? el('div', { className: 'modal-footer', children: footerChildren })
          : null,
      ],
    });

    const backdrop = el('div', {
      className: 'modal-backdrop no-print',
      on: {
        click: (ev) => {
          if (allowBackdropClose && ev.target === backdrop) {
            this.close();
          }
        },
      },
      children: [dialog],
    });

    this.activeBackdrop = backdrop;
    this.activeDialog = dialog;
    this.host.appendChild(backdrop);
    document.addEventListener('keydown', this.handleKeydownBound, true);

    const targetFocus =
      options.initialFocus ??
      footerChildren[footerChildren.length - 1] ??
      getFocusableElements(dialog)[0] ??
      dialog;
    targetFocus.focus();

    return () => {
      if (this.activeBackdrop === backdrop) {
        this.close();
      }
    };
  }

  confirm(options: ConfirmOptions): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (value: boolean) => {
        if (!settled) {
          settled = true;
          resolve(value);
        }
      };

      this.open({
        title: options.title,
        body: options.message,
        onClose: () => finish(false),
        actions: [
          {
            label: options.cancelLabel ?? 'Cancel',
            variant: 'secondary',
            onClick: () => finish(false),
          },
          {
            label: options.confirmLabel ?? 'Confirm',
            variant: options.danger ? 'danger' : 'primary',
            onClick: () => finish(true),
          },
        ],
      });
    });
  }

  close(): void {
    if (!this.activeBackdrop) {
      return;
    }

    document.removeEventListener('keydown', this.handleKeydownBound, true);
    const backdrop = this.activeBackdrop;
    const onClose = this.activeOnClose;
    const prev = this.previousFocus;

    this.activeBackdrop = null;
    this.activeDialog = null;
    this.activeOnClose = undefined;
    this.previousFocus = null;

    backdrop.remove();
    onClose?.();

    if (prev && prev.isConnected) {
      prev.focus();
    }
  }

  dispose(): void {
    this.close();
  }

  private onKeydown(event: KeyboardEvent): void {
    if (!this.activeDialog) {
      return;
    }

    if (event.key === 'Escape' && this.closeOnEscape) {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    }

    if (event.key === 'Tab') {
      const focusables = getFocusableElements(this.activeDialog);
      if (focusables.length === 0) {
        event.preventDefault();
        this.activeDialog.focus();
        return;
      }
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (!first || !last) {
        return;
      }
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !this.activeDialog.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !this.activeDialog.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }
  }
}

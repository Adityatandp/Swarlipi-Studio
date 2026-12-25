import type { ToastKind } from '../core';
import { clearNode, el } from './dom';
import { icon } from './icons';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  kind?: ToastKind;
  durationMs?: number;
  action?: ToastAction;
}

const DEFAULT_TOAST_DURATION_MS = 3200;

/**
 * Timer-safe accessible toast manager.
 * Always clears the previous hide timer before scheduling a new one so
 * rapid notifications never vanish prematurely (fixes Low severity timer bug).
 */
export class ToastManager {
  readonly element: HTMLElement;
  private hideTimer: number | undefined;
  private currentToast: HTMLElement | null = null;

  constructor(container?: HTMLElement) {
    this.element = el('div', {
      className: 'toast-container no-print',
      attrs: {
        role: 'status',
        'aria-live': 'polite',
        'aria-atomic': 'true',
      },
    });
    if (container) {
      container.appendChild(this.element);
    }
  }

  mount(parent: HTMLElement): void {
    if (!this.element.parentNode) {
      parent.appendChild(this.element);
    }
  }

  get activeTimerId(): number | undefined {
    return this.hideTimer;
  }

  show(message: string, kindOrOptions: ToastKind | ToastOptions = 'info'): void {
    const opts: ToastOptions =
      typeof kindOrOptions === 'string' ? { kind: kindOrOptions } : kindOrOptions;
    const kind: ToastKind = opts.kind ?? 'info';
    const durationMs = opts.durationMs ?? DEFAULT_TOAST_DURATION_MS;

    this.clearTimer();
    clearNode(this.element);

    const iconName =
      kind === 'success' ? 'check' : kind === 'warning' || kind === 'error' ? 'alert' : 'info';

    const toastEl = el('div', {
      className: 'toast',
      dataset: { kind },
      children: [
        icon(iconName, { size: 15 }),
        el('span', { className: 'toast-message', text: message }),
      ],
    });

    if (opts.action) {
      const action = opts.action;
      toastEl.appendChild(
        el('button', {
          type: 'button',
          className: 'toast-action',
          text: action.label,
          on: {
            click: () => {
              this.dismiss();
              action.onClick();
            },
          },
        }),
      );
    }

    toastEl.appendChild(
      el('button', {
        type: 'button',
        className: 'toast-action',
        attrs: { 'aria-label': 'Dismiss notification' },
        on: { click: () => this.dismiss() },
        children: [icon('close', { size: 12 })],
      }),
    );

    this.currentToast = toastEl;
    this.element.appendChild(toastEl);

    if (durationMs > 0) {
      this.hideTimer = window.setTimeout(() => {
        this.dismiss();
      }, durationMs);
    }
  }

  dismiss(): void {
    this.clearTimer();
    if (this.currentToast) {
      this.currentToast.remove();
      this.currentToast = null;
    }
    clearNode(this.element);
  }

  dispose(): void {
    this.dismiss();
    this.element.remove();
  }

  private clearTimer(): void {
    if (this.hideTimer !== undefined) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = undefined;
    }
  }
}

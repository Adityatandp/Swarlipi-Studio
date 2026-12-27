import { el, svg } from './dom';
import { icon } from './icons';

const INSTALLED_KEY = 'swarlipi_pwa_installed';
const DISMISSED_AT_KEY = 'swarlipi_install_dismissed_at';
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

/** True if the app is already running as an installed standalone PWA or marked installed. */
export function isAppInstalled(): boolean {
  try {
    if (localStorage.getItem(INSTALLED_KEY) === 'true') {
      return true;
    }
  } catch {
    // Ignore storage errors in private browsing.
  }
  if (typeof window === 'undefined') {
    return false;
  }
  if (window.matchMedia?.('(display-mode: standalone)').matches) {
    return true;
  }
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true;
}

function isDismissedRecently(): boolean {
  try {
    const raw = localStorage.getItem(DISMISSED_AT_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

function markInstalled(): void {
  try {
    localStorage.setItem(INSTALLED_KEY, 'true');
    localStorage.removeItem(DISMISSED_AT_KEY);
  } catch {
    // Ignore storage errors.
  }
}

function markDismissed(): void {
  try {
    localStorage.setItem(DISMISSED_AT_KEY, String(Date.now()));
  } catch {
    // Ignore storage errors.
  }
}

function isIosSafari(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  const isIos =
    /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIos) return false;
  // Show the Share -> Add to Home Screen guide on iOS Safari (not Chrome/Firefox/Edge on iOS).
  return /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
}

/**
 * Mount a non-blocking PWA install popup banner when opened in a browser.
 * - Chrome / Edge (Android & Desktop): captures `beforeinstallprompt` and triggers the native install dialog.
 * - iOS Safari: shows a brief Share -> Add to Home Screen tip.
 * - Never shows again after the app is installed (`appinstalled`, `standalone`, or accepted prompt).
 */
export function initInstallPrompt(host: HTMLElement = document.body): () => void {
  if (isAppInstalled()) {
    return () => {};
  }

  let deferredPrompt: BeforeInstallPromptEvent | null = null;
  let bannerEl: HTMLElement | null = null;

  const removeBanner = () => {
    if (bannerEl) {
      bannerEl.remove();
      bannerEl = null;
    }
  };

  const showBanner = (mode: 'native' | 'ios') => {
    if (bannerEl || isAppInstalled() || isDismissedRecently()) {
      return;
    }

    const dismiss = () => {
      markDismissed();
      removeBanner();
    };

    const appIcon = el('div', {
      className: 'install-banner-icon',
      attrs: { 'aria-hidden': 'true' },
      children: [
        svg(
          'svg',
          {
            viewBox: '0 0 24 24',
            width: 22,
            height: 22,
            fill: 'none',
            stroke: 'currentColor',
            'stroke-width': 2,
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round',
          },
          [
            svg('path', { d: 'M12 3v12' }),
            svg('path', { d: 'm7 10 5 5 5-5' }),
            svg('path', { d: 'M5 20h14' }),
          ],
        ),
      ],
    });

    const textBlock = el('div', {
      className: 'install-banner-text',
      children: [
        el('strong', { className: 'install-banner-title', text: 'Install Swarlipi Studio' }),
        el('span', {
          className: 'install-banner-desc',
          text:
            mode === 'ios'
              ? 'Tap Share, then "Add to Home Screen" for full-screen offline use.'
              : 'Install for quick access, full-screen view, and offline notation editing.',
        }),
      ],
    });

    const actions = el('div', { className: 'install-banner-actions' });
    if (mode === 'native') {
      const installBtn = el('button', {
        id: 'btnInstallPwa',
        type: 'button',
        className: 'btn btn-primary btn-sm',
        text: 'Install',
        on: {
          click: () => {
            const promptEvent = deferredPrompt;
            if (!promptEvent) {
              removeBanner();
              return;
            }
            deferredPrompt = null;
            void (async () => {
              try {
                await promptEvent.prompt();
                const choice = await promptEvent.userChoice;
                if (choice.outcome === 'accepted') {
                  markInstalled();
                } else {
                  markDismissed();
                }
              } catch {
                // Ignore prompt cancellation errors.
              } finally {
                removeBanner();
              }
            })();
          },
        },
      });
      actions.appendChild(installBtn);
      actions.appendChild(
        el('button', {
          id: 'btnDismissInstall',
          type: 'button',
          className: 'btn btn-ghost btn-sm',
          text: 'Not now',
          on: { click: dismiss },
        }),
      );
    } else {
      actions.appendChild(
        el('button', {
          id: 'btnDismissInstall',
          type: 'button',
          className: 'btn btn-primary btn-sm',
          text: 'Got it',
          on: { click: dismiss },
        }),
      );
    }

    const closeBtn = el('button', {
      type: 'button',
      className: 'btn btn-ghost btn-icon install-banner-close',
      attrs: { 'aria-label': 'Dismiss install prompt' },
      children: [icon('close', { size: 15 })],
      on: { click: dismiss },
    });

    bannerEl = el('aside', {
      id: 'pwaInstallBanner',
      className: 'install-banner no-print',
      attrs: {
        role: 'dialog',
        'aria-label': 'Install Swarlipi Studio',
        'aria-live': 'polite',
      },
      children: [appIcon, textBlock, actions, closeBtn],
    });

    host.appendChild(bannerEl);
  };

  const handleBeforeInstallPrompt = (e: Event) => {
    if (isAppInstalled()) return;
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    showBanner('native');
  };

  const handleAppInstalled = () => {
    deferredPrompt = null;
    markInstalled();
    removeBanner();
  };

  window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  window.addEventListener('appinstalled', handleAppInstalled);

  let iosTimer: ReturnType<typeof setTimeout> | null = null;
  if (isIosSafari() && !isDismissedRecently()) {
    iosTimer = setTimeout(() => showBanner('ios'), 2500);
  }

  return () => {
    if (iosTimer) clearTimeout(iosTimer);
    window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.removeEventListener('appinstalled', handleAppInstalled);
    removeBanner();
  };
}

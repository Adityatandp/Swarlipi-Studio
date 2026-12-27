import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initInstallPrompt, isAppInstalled } from '../../src/ui/installPrompt';

describe('PWA install prompt', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.textContent = '';
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockReturnValue({ matches: false }),
    });
  });

  it('shows banner on beforeinstallprompt and permanently hides after accepted install', async () => {
    const cleanup = initInstallPrompt(document.body);
    expect(document.getElementById('pwaInstallBanner')).toBeNull();

    const promptFn = vi.fn().mockResolvedValue(undefined);
    const ev = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: promptFn,
      userChoice: Promise.resolve({ outcome: 'accepted' as const, platform: 'web' }),
    });

    window.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(document.getElementById('pwaInstallBanner')).not.toBeNull();

    (document.getElementById('btnInstallPwa') as HTMLButtonElement).click();
    await new Promise((r) => setTimeout(r, 10));

    expect(promptFn).toHaveBeenCalledTimes(1);
    expect(document.getElementById('pwaInstallBanner')).toBeNull();
    expect(isAppInstalled()).toBe(true);
    cleanup();

    // Subsequent init must never show the banner again
    const cleanup2 = initInstallPrompt(document.body);
    window.dispatchEvent(ev);
    expect(document.getElementById('pwaInstallBanner')).toBeNull();
    cleanup2();
  });

  it('hides banner and suppresses it on appinstalled event', () => {
    const cleanup = initInstallPrompt(document.body);
    const ev = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: 'dismissed' as const, platform: 'web' }),
    });
    window.dispatchEvent(ev);
    expect(document.getElementById('pwaInstallBanner')).not.toBeNull();

    window.dispatchEvent(new Event('appinstalled'));
    expect(document.getElementById('pwaInstallBanner')).toBeNull();
    expect(isAppInstalled()).toBe(true);
    cleanup();
  });

  it('dismisses banner on Not now click and suppresses during cooldown', () => {
    const cleanup = initInstallPrompt(document.body);
    const ev = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: vi.fn().mockResolvedValue(undefined),
      userChoice: Promise.resolve({ outcome: 'dismissed' as const, platform: 'web' }),
    });
    window.dispatchEvent(ev);
    (document.getElementById('btnDismissInstall') as HTMLButtonElement).click();
    expect(document.getElementById('pwaInstallBanner')).toBeNull();
    expect(isAppInstalled()).toBe(false);

    // Firing beforeinstallprompt again during cooldown must not re-open it
    window.dispatchEvent(ev);
    expect(document.getElementById('pwaInstallBanner')).toBeNull();
    cleanup();
  });

  it('never shows when running in standalone display mode', () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockReturnValue({ matches: true }),
    });
    expect(isAppInstalled()).toBe(true);
    const cleanup = initInstallPrompt(document.body);
    window.dispatchEvent(new Event('beforeinstallprompt', { cancelable: true }));
    expect(document.getElementById('pwaInstallBanner')).toBeNull();
    cleanup();
  });
});

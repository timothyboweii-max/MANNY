'use client';

import { useEffect } from 'react';

/**
 * Registers the service worker for PWA offline-shell behavior.
 * Mount once in the root layout. No UI, runs side effects only.
 */
export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV !== 'production') return; // Skip in dev to avoid stale caches

    const register = async () => {
      try {
        await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      } catch (err) {
        console.error('Service worker registration failed:', err);
      }
    };

    // Defer registration until after page load to avoid competing with critical resources
    if (document.readyState === 'complete') {
      register();
    } else {
      window.addEventListener('load', register, { once: true });
    }
  }, []);

  return null;
}

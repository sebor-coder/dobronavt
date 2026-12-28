import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { useAppStore } from './store/useAppStore';
import { App } from './App';
import './index.css';

// Register Service Worker with updateViaCache: 'none' so iPadOS standalone PWA
// never gets trapped by GitHub Pages' 10-minute HTTP cache on sw.js.
if (typeof window !== 'undefined' && import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false;

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      const store = useAppStore.getState();
      if (store.activeView === 'onboarding') {
        window.location.reload();
      } else {
        store.setSwUpdateReady(true);
      }
    });

    const swUrl = `${import.meta.env.BASE_URL}sw.js`;
    navigator.serviceWorker
      .register(swUrl, { scope: import.meta.env.BASE_URL, updateViaCache: 'none' })
      .then((reg) => {
        reg.update().catch(() => {});
        const checkUpdate = () => {
          reg.update().catch(() => {});
        };
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) checkUpdate();
        });
        window.addEventListener('pageshow', checkUpdate);
      })
      .catch(() => {});
  });
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}

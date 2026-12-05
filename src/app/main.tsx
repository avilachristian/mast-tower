import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { attemptAutoBundleRecovery } from '@/shared/pwa/bundleRecovery';
import { registerPwaServiceWorker } from '@/shared/pwa/pwaManager';
import { useUiStore } from '@/shared/state/uiStore';
import { App } from './App';
import './index.css';

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    void attemptAutoBundleRecovery();
  });
}

async function bootstrap() {
  await Promise.race([
    Promise.all([
      useUiStore.getState().hydrateUiStorage(),
    ]),
    new Promise<void>((resolve) => {
      window.setTimeout(resolve, 1500);
    }),
  ]);

  registerPwaServiceWorker();

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
}

void bootstrap();

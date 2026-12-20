import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

// Register service worker only when supported (prevents errors on older iOS Safari / restricted WebViews)
try {
  if (typeof window !== 'undefined' && 'serviceWorker' in navigator && window.isSecureContext) {
    registerSW({
      immediate: true,
      onRegisterError() {
        // Non-fatal in private windows or restricted WebViews
      },
    });
  }
} catch {
  // Ignore SW registration failures
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}

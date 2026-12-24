import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Two-tier demo-key quota & auth failure listener (registered before React renders)
declare global {
  interface Window {
    gm_authFailure?: () => void;
    __gmpQuotaErrorDispatched?: boolean;
  }
}

const dispatchGmpQuotaExceeded = () => {
  if (window.__gmpQuotaErrorDispatched) return;
  window.__gmpQuotaErrorDispatched = true;
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};

const prevAuthFailure = window.gm_authFailure;
window.gm_authFailure = () => {
  dispatchGmpQuotaExceeded();
  if (typeof prevAuthFailure === 'function') prevAuthFailure();
};

const originalConsoleError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  try {
    const joined = args
      .map((a) => (typeof a === 'string' ? a : a instanceof Error ? a.message : ''))
      .join(' ');
    if (
      joined.includes('OverQuotaMapError') ||
      joined.includes('QuotaExceededError') ||
      joined.includes('ApiNotActivatedMapError') ||
      joined.includes('RESOURCE_EXHAUSTED')
    ) {
      dispatchGmpQuotaExceeded();
    }
  } catch {
    // ignore inspection errors
  }
  originalConsoleError(...args);
};

createRoot(document.getElementById('root')!).render(<App />);

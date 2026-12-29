import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { setThemePersistence } from '@scrolled/design';
import { App } from '@/App';
import '@scrolled/design/tokens.css';
import '@/styles/index.css';

setThemePersistence({
  persist: (mode) => {
    try {
      localStorage.setItem('scrolled-admin.theme', mode);
    } catch {
      // Storage may be blocked; the theme store still applies the class.
    }
  },
});

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: Infinity, refetchOnWindowFocus: false } },
});

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Root element missing');

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);

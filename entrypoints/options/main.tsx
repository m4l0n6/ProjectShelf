import ReactDOM from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { createQueryClient } from '@/lib/queries';
import { isDark, setTheme } from '@/lib/theme';
import App from './App';
import '@/assets/style.css';

setTheme(isDark());

ReactDOM.createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={createQueryClient()}>
    <App />
  </QueryClientProvider>,
);

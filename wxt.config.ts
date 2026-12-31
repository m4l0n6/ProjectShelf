import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: 'ProjectShelf',
    permissions: ['sidePanel', 'storage', 'alarms'],
    host_permissions: ['https://api.github.com/*', 'https://gitlab.com/api/*'],
    action: { default_title: 'Open ProjectShelf' },
  },
});

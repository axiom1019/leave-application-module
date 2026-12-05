// Vite settings for the web app (React + Tailwind).
// In development the browser calls /api/... on port 5174, and Vite forwards it to the API on 5100,
// so the browser sees one address and the login cookie just works.
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // Read the one repo-root .env. Only variables starting with VITE_ reach the browser,
  // so never change envPrefix, or secrets could be exposed.
  envDir: '../..',
  plugins: [react(), tailwindcss()],
  server: {
    port: 5174,
    strictPort: true,
    proxy: {
      '/api': { target: 'http://127.0.0.1:5100' },
    },
  },
});

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

// GitHub Pages project site sub-path. Override with VITE_BASE=/ for a root deploy.
const BASE = process.env.VITE_BASE || '/donggyeong-sanchaek-v2-test/';

export default defineConfig(() => {
  return {
    base: BASE,
    plugins: [
      react(),
      tailwindcss(),
      {
        // Static-host friendly routes: /admin/ and SPA fallback both serve index.html.
        name: 'copy-spa-entrypoints',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          const indexFile = path.join(distDir, 'index.html');
          if (!fs.existsSync(indexFile)) return;
          const html = fs.readFileSync(indexFile);
          const adminDir = path.join(distDir, 'admin');
          fs.mkdirSync(adminDir, { recursive: true });
          fs.writeFileSync(path.join(adminDir, 'index.html'), html);
          fs.writeFileSync(path.join(distDir, '404.html'), html);
          // Disable Jekyll processing on GitHub Pages
          fs.writeFileSync(path.join(distDir, '.nojekyll'), '');
        },
      },
    ],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

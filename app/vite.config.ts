import { defineConfig } from 'vite';

// base './' : das gebaute Paket laeuft unter jedem Pfad und hinter beiden Servern.
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? 'dev') },
  build: { outDir: 'dist', emptyOutDir: true },
});

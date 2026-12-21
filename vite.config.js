import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// singlefile: JS + CSS tek bir index.html icine gomulur.
// Boylece dosyaya cift tiklayarak (file://) tarayicida acilabilir.
// `--mode bridge` builds the hidden page that carries online rooms (see src/online/p2p.js)
export default defineConfig(({ mode }) => ({
  base: './',
  build: mode === 'bridge' ? { emptyOutDir: false, rollupOptions: { input: 'bridge.html' } } : {},
  plugins: [viteSingleFile()],
  server: {
    port: 3000,
    open: false
  }
}));

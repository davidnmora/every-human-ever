import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 900, rolldownOptions: { input: ['index.html', 'tree/index.html', 'river/index.html', 'family/index.html'] } },
});

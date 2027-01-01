export default {
  base: './',
  build: {
    target: 'es2022',
    rollupOptions: { input: { index: 'index.html', lab: 'lab.html' } },
    chunkSizeWarningLimit: 3000,
  },
  worker: { format: 'es' },
};

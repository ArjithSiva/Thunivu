import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom', 'react-router-dom'],
          baseui: ['@base-ui/react/select', '@base-ui/react/checkbox', '@base-ui/react/drawer'],
          motion: ['motion'],
          realtime: ['socket.io-client'],
          icons: ['lucide-react'],
          shared: ['@thunivu/shared'],
        },
      },
    },
  },
});

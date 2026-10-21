
  import { defineConfig } from 'vite';
  import vue from '@vitejs/plugin-vue';
  import path from 'path';

  export default defineConfig({
    plugins: [vue()],
    resolve: {
      extensions: ['.js', '.jsx', '.ts', '.tsx', '.vue', '.json'],
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
    build: {
      target: 'esnext',
      outDir: 'build',
    },
    define: {
      'window.__IS_VERCEL__': JSON.stringify(Boolean(process.env.VERCEL || process.env.VERCEL_ENV)),
    },
    server: {
      host: true,       // Listen on all interfaces (0.0.0.0) — enables mobile access
      port: 3000,
      open: true,
      proxy: {
        '/api': {
          target: 'http://localhost:3001',
          changeOrigin: true,
          secure: false,
        }
      }
    },
  });
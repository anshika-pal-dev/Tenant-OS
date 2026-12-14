import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rootDomain = (env.VITE_ROOT_DOMAIN || env.VITE_BASE_DOMAIN || 'lvh.me').replace(/^\./, '');
  const apiProxyTarget = env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:5000';
  const allowedHosts = Array.from(
    new Set(['localhost', '.localhost', '.lvh.me', '.1vh.me', `.${rootDomain}`])
  );

  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      port: 5173,
      allowedHosts,
      proxy: {
        '/api': {
          target: apiProxyTarget,
          changeOrigin: false,
        },
        '/ping': {
          target: apiProxyTarget,
          changeOrigin: false,
        },
      },
    },
  };
});

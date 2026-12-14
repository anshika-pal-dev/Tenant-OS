import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const rootDomain = (env.VITE_ROOT_DOMAIN || env.VITE_BASE_DOMAIN || 'lvh.me').replace(/^\./, '');
  const allowedHosts = Array.from(
    new Set(['localhost', '.localhost', '.lvh.me', '.1vh.me', `.${rootDomain}`])
  );

  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      port: 5173,
      allowedHosts,
    },
  };
});

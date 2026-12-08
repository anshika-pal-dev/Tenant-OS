import { defineConfig } from 'vite'

export default defineConfig({
  server: {
    host: true,
    allowedHosts: ['.localhost', '.lvh.me', '.1vh.me']
  }
})

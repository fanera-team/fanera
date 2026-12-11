import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiProxyTarget = env.API_PROXY_TARGET || env.VITE_API_URL || 'http://localhost:3001'
  const collabProxyTarget = env.COLLAB_PROXY_TARGET || 'http://localhost:3002'

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      proxy: {
        '/api': {
          target: apiProxyTarget,
        },
        '/collab/': {
          target: collabProxyTarget,
          ws: true,
        },
      },
    },
  }
})

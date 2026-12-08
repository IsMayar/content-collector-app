import basicSsl from '@vitejs/plugin-basic-ssl'
import { fileURLToPath, URL } from 'node:url'
import { loadEnv, searchForWorkspaceRoot } from 'vite'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    build: { manifest: true },
    plugins: [
      ...(env.VITE_DEV_HTTPS === 'true' ? [basicSsl()] : []),
      react(),
      tailwindcss(),
      {
        name: 'private-page-security',
        configureServer(server) {
          server.middlewares.use((req, res, next) => {
            if (!req.url?.startsWith('/api/')) {
              res.setHeader('X-Frame-Options', 'DENY')
              res.setHeader('Content-Security-Policy', "frame-ancestors 'none'")
              res.setHeader('Referrer-Policy', 'no-referrer')
            }
            next()
          })
        },
        configurePreviewServer(server) {
          server.middlewares.use((req, res, next) => {
            if (!req.url?.startsWith('/api/')) {
              res.setHeader('X-Frame-Options', 'DENY')
              res.setHeader('Content-Security-Policy', "frame-ancestors 'none'")
              res.setHeader('Referrer-Policy', 'no-referrer')
            }
            next()
          })
        },
      },
    ],
    resolve: {
      alias: {
        ...(mode === 'test' || mode === 'browser-test'
          ? {
              '@/mocks': fileURLToPath(
                new URL('./tests/support/mocks', import.meta.url),
              ),
            }
          : {}),
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    server: {
      ...(mode === 'test' || mode === 'browser-test'
        ? {
            fs: {
              allow: [
                searchForWorkspaceRoot(process.cwd()),
                fileURLToPath(
                  new URL(
                    '../backend/src/main/resources/templates/',
                    import.meta.url,
                  ),
                ),
              ],
            },
          }
        : {}),
      watch: { ignored: ['**/.artifacts/**'] },
      port: 5173,
      strictPort: true,
      proxy: {
        '/api': {
          target: env.VITE_API_PROXY_TARGET || 'http://127.0.0.1:8080',
          changeOrigin: true,
        },
      },
    },
    test: {
      include: ['tests/unit/**/*.test.{ts,tsx}'],
      environment: 'jsdom',
      setupFiles: ['./tests/unit/setup.ts'],
      environmentOptions: { jsdom: { url: 'http://localhost:5173/' } },
      restoreMocks: true,
    },
  }
})

import { readFileSync } from 'node:fs'
import { mergeConfig } from 'vite'
import { defineConfig } from 'vitest/config'
import baseConfig from './vite.config'

// This server is used only by Playwright. The normal app has no mock bootstrap.
export default defineConfig(async (configEnv) => {
  const config = await (typeof baseConfig === 'function'
    ? baseConfig(configEnv)
    : baseConfig)
  return mergeConfig(config, {
    plugins: [
      {
        name: 'browser-test-bootstrap',
        apply: 'serve',
        transformIndexHtml: {
          order: 'pre',
          handler(html: string) {
            return html.replace(
              '/src/app/main.tsx',
              '/tests/support/browserMain.ts',
            )
          },
        },
        configureServer(server) {
          server.middlewares.use('/mockServiceWorker.js', (_req, res) => {
            res.setHeader('Content-Type', 'application/javascript')
            res.end(
              readFileSync(
                new URL(
                  './tests/support/assets/mockServiceWorker.js',
                  import.meta.url,
                ),
              ),
            )
          })
        },
      },
    ],
  })
})

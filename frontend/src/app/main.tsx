import { App } from '@/app/App'
import { env } from '@/config/env'
import '@/styles/globals.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

async function start() {
  const protectedStaging = document.querySelector(
    'meta[name="asanshare-protected-staging"][content="true"]',
  )
  if (env.production && !protectedStaging && 'serviceWorker' in navigator)
    void navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .catch(() => {})
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
void start().catch(() => {
  document.getElementById('root')!.textContent =
    'The application could not start. Check your connection and refresh.'
})

// Candidate only. Never use as the current disconnected Pages overlay.
import { createPagesBridge } from './api-bridge.mjs'
import { safeUnavailable } from './forwarding-contract.mjs'
import accessProbe from './access-probe.mjs'

const bridge = createPagesBridge()
export default { async fetch(request, env) {
  const path = new URL(request.url).pathname
  if (path !== '/api' && !path.startsWith('/api/')) {
    return env?.ASSETS ? env.ASSETS.fetch(request) : safeUnavailable()
  }
  if (env?.ASANSHARE_API_FORWARDING_ENABLED === 'true') return bridge.fetch(request, env)
  return accessProbe.fetch(request, env)
} }

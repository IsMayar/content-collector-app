// Candidate only. Do not expose a public route or workers.dev address.
import { createPrivateBridge, createPrivateBindingProbe } from './api-bridge.mjs'
const bridge = createPrivateBridge()
const probe = createPrivateBindingProbe()
export default { async fetch(request, env) {
  if (env?.ASANSHARE_API_FORWARDING_ENABLED === 'true') return bridge.fetch(request, env)
  return probe.fetch(request, env)
} }

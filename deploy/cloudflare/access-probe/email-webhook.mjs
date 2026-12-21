// Separate, default-deny ingress for the single Resend callback. The original
// body is authenticated at both edge hops and again by the Spring controller.
const callback = 'https://staging.asanshare.com/api/v1/webhooks/email'
export const emailWebhookTarget = 'http://staging.asanshare.com:8080/api/v1/webhooks/email'
const maxBody = 65536
const encoder = new TextEncoder()
const sender = 'no-reply@mail.staging.asanshare.com'
const signedHeaders = ['svix-id', 'svix-timestamp', 'svix-signature']

const productionCallback = 'https://asanshare.com/api/v1/webhooks/email'
export const productionEmailWebhookTarget = 'http://asanshare.com:8080/api/v1/webhooks/email'
export function isEmailWebhook(request) {
  return request.method === 'POST' && request.url === callback
}
export function isProductionEmailWebhook(request) {
  return request.method === 'POST' && request.url === productionCallback
}

function base64(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null
  try {
    const decoded = atob(value)
    if (btoa(decoded) !== value) return null
    return Uint8Array.from(decoded, c => c.charCodeAt(0))
  } catch { return null }
}
function secretBytes(secret) {
  if (typeof secret !== 'string' || !secret.startsWith('whsec_') || secret.length > 128) return null
  const key = base64(secret.slice(6))
  return key && key.length >= 16 && key.length <= 64 ? key : null
}

async function readBounded(request) {
  const length = request.headers.get('content-length')
  if (length !== null && (!/^[0-9]{1,6}$/.test(length) || Number(length) > maxBody)) return null
  if (!request.body) return null
  const reader = request.body.getReader()
  const chunks = []
  let size = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.byteLength
      if (size > maxBody) {
        // Cancel without waiting on another tee branch.
        void reader.cancel().catch(() => {})
        return null
      }
      chunks.push(value)
    }
    if (!size || (length !== null && size !== Number(length))) return null
    const bytes = new Uint8Array(size)
    let offset = 0
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength }
    return bytes
  } finally { reader.releaseLock() }
}

export function webhookResponse(status) {
  return new Response(JSON.stringify(status === 200 ? { accepted: true } : { error: 'EMAIL_WEBHOOK_REJECTED' }), {
    status, headers: {
      'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
      'Strict-Transport-Security': 'max-age=31536000', 'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer',
    },
  })
}

// No timestamp, signature, payload, or secret is logged. No caller-provided
// identity is trusted. The signed sender limits this shared Resend account
// callback to the approved staging identity.
export function verifyEmailWebhook(request, env, now = Date.now()) {
  return verifyFor(request, isEmailWebhook, env?.ASANSHARE_EMAIL_WEBHOOK_ENABLED, env?.ASANSHARE_EMAIL_WEBHOOK_SECRET, sender, now)
}
export function verifyProductionEmailWebhook(request, env, now = Date.now()) {
  return verifyFor(request, isProductionEmailWebhook, env?.ASANSHARE_PRODUCTION_EMAIL_WEBHOOK_ENABLED, env?.ASANSHARE_PRODUCTION_EMAIL_WEBHOOK_SECRET, 'no-reply@asanshare.com', now)
}
async function verifyFor(request, matches, enabled, secret, sender, now) {
  if (!matches(request) || enabled !== 'true') return null
  const key = secretBytes(secret)
  if (!key) return null
  const media = request.headers.get('content-type') ?? ''
  const encoding = request.headers.get('content-encoding')
  if (!/^application\/json(?:\s*;\s*charset\s*=\s*utf-8)?$/i.test(media) ||
      (encoding !== null && encoding.toLowerCase() !== 'identity')) return null
  const [id, timestamp, signature] = signedHeaders.map(h => request.headers.get(h))
  if (!id || !/^[A-Za-z0-9_-]{1,200}$/.test(id) ||
      !timestamp || !/^[0-9]{1,12}$/.test(timestamp) ||
      Math.abs(Math.floor(now / 1000) - Number(timestamp)) > 300 ||
      !signature || signature.length > 4096) return null
  const bytes = await readBounded(request)
  if (!bytes) return null
  const prefix = encoder.encode(id + '.' + timestamp + '.')
  const signed = new Uint8Array(prefix.length + bytes.length)
  signed.set(prefix); signed.set(bytes, prefix.length)
  const cryptoKey = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
  let valid = false
  for (const candidate of signature.split(' ')) {
    if (!candidate.startsWith('v1,')) continue
    const sig = base64(candidate.slice(3))
    if (sig?.length === 32 && await crypto.subtle.verify('HMAC', cryptoKey, sig, signed)) valid = true
  }
  if (!valid) return null
  const payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  const from = payload?.data?.from
  if (typeof from !== 'string') return null
  // A valid callback for another sender is acknowledged without dispatching it.
  if (from !== sender && from !== 'AsanShare <' + sender + '>') return { ignored: true }
  const headers = new Headers({ 'Content-Type': 'application/json' })
  signedHeaders.forEach((h, i) => headers.set(h, [id, timestamp, signature][i]))
  return { headers, bytes }
}

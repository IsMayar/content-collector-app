import { worker } from './mocks/browser'

await worker.start({
  quiet: true,
  onUnhandledRequest(request, print) {
    if (new URL(request.url).pathname.startsWith('/api/')) print.error()
  },
})
await import('@/app/main')

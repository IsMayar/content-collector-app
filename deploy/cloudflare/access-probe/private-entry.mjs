// Candidate only. Do not expose a public route or workers.dev address.
import { createPrivateBridge } from './api-bridge.mjs'
const bridge = createPrivateBridge()
export default bridge

# VPS scanner transport candidate — not activated

This branch introduces only the server-side scan protocol and tests. The current deployed probe remains unchanged. Do not install or enable the scan command until the protocol, security review and Java client are complete.

- SSH forced command exact allowlist: asanshare-probe-v1 and asanshare-scan-v1. All other commands rejected. No forwarding, PTY, root, sudo or Docker group.
- Client sends raw nonempty bytes (max 100 MiB), then closes stdin. Response must be exactly CLEAN followed by newline with exit 0, or INFECTED followed by newline with exit 1. All other outcomes, timeouts or truncated output are unavailable. Client must use a pinned host key, dedicated restricted credential, bounded output and total deadline; never log file contents or keys.
- Scanner service uses the local Unix socket only, one operation at a time with a pre-created lock in a root-owned directory. Deployment must configure access to the socket explicitly and consider that group membership exposes other clamd commands to a compromised local account. Evaluate a separate broker before activation. Do not publish clamd TCP.
- Require loaded daily signature timestamp at most 48 hours old (candidate threshold), enable clamd VERSION, configure UTC, verify actual response format and freshclam reload behavior against installed 1.5.5. Unknown versions fail closed. No customer uploads until live freshness and full-size scan tests pass.
- No temp upload file in scanner adapter. The image broker is separate work: fixed image digest, isolated networkless execution, bounded input/output and deadlines, no unrestricted Docker access for SSH account, validation of PNG outputs in backend.
- Tests: cd deploy/security-vps && python3 -m unittest -v test_scanner_transport.py. These tests are not hosted acceptance. Add required CI gate and negative/live tests before deployment.
- Railway currently remains disabled; no secrets committed, no new port, no deployment. London data-processing region requires privacy review before real customer data.

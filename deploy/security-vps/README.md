# VPS scanner transport candidate — not activated

This branch introduces the scanner broker, restricted SSH client and tests. The current deployed probe remains unchanged. Do not install or enable the scan command until review, CI and live synthetic verification are complete.

- SSH forced command exact allowlist: asanshare-probe-v1 and asanshare-scan-v1. All other commands rejected. No forwarding, PTY, root, sudo or Docker group.
- Client sends raw nonempty bytes (max 100 MiB), then closes stdin. Response must be exactly CLEAN followed by newline with exit 0, or INFECTED followed by newline with exit 1. All other outcomes, timeouts or truncated output are unavailable. Client must use a pinned host key, dedicated restricted credential, bounded output and total deadline; never log file contents or keys.
- The SSH account must stay out of the clamav and docker groups. The new socket-activated broker runs as a separate unprivileged asanshare-scanner identity with supplementary clamav group, read-only filesystem, AF_UNIX only, bounded concurrency and a root-owned lock. The SSH dispatcher can only submit bounded raw bytes over the dedicated local broker socket. No public clamd TCP. Review service hardening and test socket permissions before activation.
- Require loaded daily signature timestamp at most 48 hours old (candidate threshold), enable clamd VERSION, configure UTC, verify actual response format and freshclam reload behavior against installed 1.5.5. Unknown versions fail closed. No customer uploads until live freshness and full-size scan tests pass.
- No temp upload file in scanner adapter. The image broker is separate work: fixed image digest, isolated networkless execution, bounded input/output and deadlines, no unrestricted Docker access for SSH account, validation of PNG outputs in backend.
- Tests: cd deploy/security-vps && python3 -m unittest -v test_scanner_transport.py. These tests are not hosted acceptance. Add required CI gate and negative/live tests before deployment.
- Railway currently remains disabled; no secrets committed, no new port, no deployment. London data-processing region requires privacy review before real customer data.

## Backend opt-in

CLAMAV_TRANSPORT=ssh selects the dedicated SSH client; SECURITY_VPS_HOST, SECURITY_VPS_KEY_FILE and SECURITY_VPS_KNOWN_HOSTS_FILE are required. Use an operator-provisioned mode-0600 private key file and exact pinned ED25519 known-host entry; paths must be absolute, without spaces or traversal. Runtime needs /usr/bin/ssh (not yet installed by the backend image). Default tcp preserves local fixtures; SSH failures never fall back to TCP. Do not set SSH mode on deployed services yet. The image broker is still pending.

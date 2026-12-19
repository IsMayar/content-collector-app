#!/usr/bin/env bash
# Scheduling adapter. Requires an independently reviewed, persistent writer fence.
# A static environment variable alone must never authorize an unattended snapshot.
set -euo pipefail
umask 077
unset BACKUP_QUIESCED
: "${BACKUP_FENCE_CHECK:?Require an installed persistent-fence verification executable}"
: "${BACKUP_LOCK_DIR:?Require a dedicated trusted lock directory}"
[[ "$BACKUP_FENCE_CHECK" == /* && -f "$BACKUP_FENCE_CHECK" && -x "$BACKUP_FENCE_CHECK" ]] || exit 2
[[ "$BACKUP_LOCK_DIR" == /* && -d "$BACKUP_LOCK_DIR" && ! -L "$BACKUP_LOCK_DIR" ]] || exit 2
command -v flock >/dev/null
exec 9>"$BACKUP_LOCK_DIR/snapshot.lock"
flock -n 9 || { echo "Backup refused: another snapshot is running" >&2; exit 2; }
# The checker must prove an already established fence that persists until an
# explicit operator release. This adapter never establishes or removes it.
if ! "$BACKUP_FENCE_CHECK"; then
    echo "Backup refused: persistent writer fence not verified" >&2
    exit 2
fi
export BACKUP_QUIESCED=yes
script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
bash "$script_dir/snapshot.sh"
unset BACKUP_QUIESCED
# If verification fails, do not report success or attempt to unfence writers.
if ! "$BACKUP_FENCE_CHECK"; then
    echo "Backup requires incident review: post-snapshot fence verification failed" >&2
    exit 2
fi
echo "Scheduled snapshot completed; writer fence remains in place"

#!/usr/bin/env bash
# Run from a trusted backup host with encrypted temporary storage and a read-only source identity.
set -euo pipefail
umask 077
: "${BACKUP_QUIESCED:?Confirm all writers are fenced before starting}"
[[ "$BACKUP_QUIESCED" == yes ]] || exit 2
: "${PGHOST:?}" "${PGDATABASE:?}" "${PGUSER:?}" "${PGSSLMODE:?}"
[[ "$PGSSLMODE" == verify-full ]] || { echo "Require verified database TLS" >&2; exit 2; }
: "${STAGING_SOURCE:?}" "${PRIVATE_SOURCE:?}" "${BACKUP_DESTINATION:?}"
: "${BACKUP_TMPDIR:?Encrypted scratch directory required}"
[[ "$STAGING_SOURCE" != "$PRIVATE_SOURCE" ]] || exit 2
# Destination must be a preconfigured encrypted remote, independent from the live provider.
[[ "$BACKUP_DESTINATION" == *:* && "$STAGING_SOURCE" == *:* && "$PRIVATE_SOURCE" == *:* ]] || exit 2
source_staging_remote="${STAGING_SOURCE%%:*}"
source_private_remote="${PRIVATE_SOURCE%%:*}"
backup_remote="${BACKUP_DESTINATION%%:*}"
[[ "$backup_remote" != "$source_staging_remote" && "$backup_remote" != "$source_private_remote" ]] || exit 2
for tool in pg_dump pg_restore rclone sha256sum mktemp awk; do command -v "$tool" >/dev/null; done
# Reject inline backends, remote-option overrides and ordinary unencrypted
# destinations before creating even a temporary database dump. A crypt type
# is a minimum check, not proof of correct encryption settings or independence.
[[ "$backup_remote" =~ ^[[:alnum:]_][[:alnum:]_.-]*$ ]] || {
  echo "Backup destination must use a named, configured crypt remote" >&2
  exit 2
}
if ! rclone listremotes --long | awk -v name="$backup_remote:" '
    $1 == name && $2 == "crypt" { matches++ }
    END { exit (matches != 1) }
'; then
  echo "Backup destination must be configured as a crypt remote" >&2
  exit 2
fi
tmp="$(mktemp -d "$BACKUP_TMPDIR/contentflow.XXXXXXXX")"
trap 'rm -rf -- "$tmp"' EXIT
stamp="$(date -u +%Y%m%dT%H%M%SZ)-${tmp##*.}"
destination="${BACKUP_DESTINATION%/}/$stamp"
pg_dump --format=custom --no-password --file="$tmp/database.dump"
pg_restore --list "$tmp/database.dump" >/dev/null
(cd "$tmp" && sha256sum database.dump > database.sha256)
rclone copy "$tmp" "$destination/database" --immutable
rclone check "$tmp" "$destination/database" --download
rclone copy "$STAGING_SOURCE" "$destination/staging" --metadata --immutable
rclone check "$STAGING_SOURCE" "$destination/staging" --download
rclone copy "$PRIVATE_SOURCE" "$destination/private" --metadata --immutable
rclone check "$PRIVATE_SOURCE" "$destination/private" --download
# Scheduled snapshots must revalidate the persistent fence before publishing COMPLETE.
if [[ -n "${BACKUP_FENCE_CHECK:-}" ]]; then
  [[ "$BACKUP_FENCE_CHECK" == /* && -f "$BACKUP_FENCE_CHECK" && -x "$BACKUP_FENCE_CHECK" ]] || exit 2
  "$BACKUP_FENCE_CHECK" || { echo "Backup refused: final writer fence not verified" >&2; exit 2; }
fi
printf 'snapshot=%s\n' "$stamp" > "$tmp/COMPLETE"
rclone copyto "$tmp/COMPLETE" "$destination/COMPLETE" --immutable
echo "Verified snapshot created: $stamp"

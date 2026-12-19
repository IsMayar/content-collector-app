#!/usr/bin/env bash
# Isolated CI drill; never accepts production database or bucket credentials.
set -euo pipefail
umask 077
# Keep the disposable server and CI client on the same supported major version.
major="${RECOVERY_POSTGRES_MAJOR:-17}"
case "$major" in
  17|18) ;;
  *) echo 'Unsupported recovery fixture PostgreSQL major' >&2; exit 2 ;;
esac
root="$(mktemp -d)"
suffix="${root##*.}"
container="contentflow-recovery-${suffix,,}"
trap 'docker rm -f "$container" >/dev/null 2>&1 || true; rm -rf -- "$root"' EXIT
unset PGHOST PGHOSTADDR PGPORT PGDATABASE PGUSER PGPASSWORD PGPASSFILE PGSERVICE PGSERVICEFILE PGOPTIONS PGSSLROOTCERT PGSSLCERT PGSSLKEY
mkdir -p "$root/source/staging" "$root/source/private" "$root/backup" "$root/plain" "$root/scratch" "$root/restore/staging" "$root/restore/private"
printf 'staging fixture\n' > "$root/source/staging/pending"
printf 'private fixture\n' > "$root/source/private/canonical"
# Disposable PostgreSQL with verified TLS. Generate a test CA and server certificate.
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=RecoveryTestCA -keyout "$root/ca.key" -out "$root/ca.crt" >/dev/null 2>&1
openssl req -newkey rsa:2048 -nodes -subj /CN=localhost -keyout "$root/server.key" -out "$root/server.csr" >/dev/null 2>&1
printf 'subjectAltName=DNS:localhost\nextendedKeyUsage=serverAuth\n' > "$root/extensions"
openssl x509 -req -in "$root/server.csr" -CA "$root/ca.crt" -CAkey "$root/ca.key" -CAcreateserial -days 1 -extfile "$root/extensions" -out "$root/server.crt" >/dev/null 2>&1
# Copy TLS material into a disposable image to avoid privileged host mounts.
mkdir "$root/image"
cp "$root/server.key" "$root/server.crt" "$root/image/"
cat > "$root/image/Dockerfile" <<'DOCKER'
ARG POSTGRES_MAJOR=17
FROM postgres:${POSTGRES_MAJOR}
COPY --chown=postgres:postgres server.key server.crt /etc/postgresql/
RUN chmod 0600 /etc/postgresql/server.key
DOCKER
docker build -q --build-arg "POSTGRES_MAJOR=$major" -t "$container" "$root/image" >/dev/null
trap 'docker rm -f "$container" >/dev/null 2>&1 || true; docker image rm "$container" >/dev/null 2>&1 || true; rm -rf -- "$root"' EXIT
export PGPASSWORD="$(openssl rand -hex 24)"
export POSTGRES_PASSWORD="$PGPASSWORD"
docker run -d --name "$container" -e POSTGRES_PASSWORD -p 127.0.0.1::5432 "$container" -c ssl=on -c ssl_cert_file=/etc/postgresql/server.crt -c ssl_key_file=/etc/postgresql/server.key >/dev/null
export PGHOST=localhost PGPORT="$(docker port "$container" 5432/tcp | cut -d: -f2)" PGUSER=postgres PGDATABASE=postgres PGSSLMODE=verify-full PGSSLROOTCERT="$root/ca.crt"
for attempt in {1..60}; do
  if psql -X -Atqc 'select 1' >/dev/null 2>&1; then break; fi
  sleep 1
done
server_version="$(psql -X -Atqc 'show server_version_num')"
[[ "$server_version" =~ ^[0-9]+$ && $((server_version / 10000)) == "$major" ]]
for client in psql pg_dump pg_restore; do
  version="$("$client" --version)"
  [[ "$version" == *" (PostgreSQL) $major."* ]] || { echo "Unexpected $client major" >&2; exit 1; }
done
psql -X -v ON_ERROR_STOP=1 -c 'create database source_fixture' -c 'create database restore_fixture'
export PGDATABASE=source_fixture
psql -X -v ON_ERROR_STOP=1 -c "create table fixture(id integer primary key, object_key text not null); insert into fixture values (1,'canonical');"
# Exercise rclone crypt on independent local fixture storage; no external accounts.
export RCLONE_CONFIG="$root/rclone.conf"
password="$(rclone obscure "$(openssl rand -hex 32)")"
cat > "$RCLONE_CONFIG" <<CONFIG
[source]
type = alias
remote = $root/source
[plain]
type = alias
remote = $root/plain
[encrypted]
type = crypt
remote = $root/backup
password = $password
CONFIG
unset password
export STAGING_SOURCE=source:staging PRIVATE_SOURCE=source:private BACKUP_DESTINATION=encrypted:snapshots BACKUP_TMPDIR="$root/scratch"
if BACKUP_QUIESCED=no bash deploy/backup/snapshot.sh; then echo 'Unfenced backup accepted' >&2; exit 1; fi
# A different remote name alone must never be mistaken for client-side encryption.
for invalid_destination in plain:snapshots missing:snapshots :local:unused encrypted,no_data_encryption=true:snapshots; do
  status=0
  BACKUP_DESTINATION="$invalid_destination" BACKUP_QUIESCED=yes bash deploy/backup/snapshot.sh || status=$?
  [[ "$status" == 2 ]] || { echo 'Invalid backup destination not rejected by preflight' >&2; exit 1; }
done
test -z "$(find "$root/plain" "$root/scratch" -mindepth 1 -print -quit)"
# Reject a scheduled snapshot whose persistent fence fails at the final check.
mkdir "$root/lock"
cat > "$root/check-fence" <<'CHECK'
#!/usr/bin/env bash
set -eu
if [[ -e "$FENCE_FIXTURE" ]]; then exit 1; fi
touch "$FENCE_FIXTURE"
CHECK
chmod 700 "$root/check-fence"
export FENCE_FIXTURE="$root/fence-checked"
if BACKUP_DESTINATION=encrypted:failed-fence BACKUP_LOCK_DIR="$root/lock" BACKUP_FENCE_CHECK="$root/check-fence" bash deploy/backup/scheduled-snapshot.sh; then
  echo 'Failed final fence accepted' >&2; exit 1
fi
[[ -f "$FENCE_FIXTURE" ]]
[[ -z "$(rclone lsf encrypted:failed-fence --recursive --files-only | grep '/COMPLETE"$(rclone lsf encrypted:snapshots --dirs-only)"
[[ -n "$snapshot" && "$snapshot" != *$'\n'* ]]
snapshot="encrypted:snapshots/${snapshot%/}"
rclone copyto "$snapshot/COMPLETE" "$root/COMPLETE"
test -s "$root/COMPLETE"
rclone copy "$snapshot/database" "$root/restore"
(cd "$root/restore" && sha256sum -c database.sha256)
PGDATABASE=restore_fixture pg_restore --dbname=restore_fixture --exit-on-error --no-owner --no-privileges "$root/restore/database.dump"
[[ "$(PGDATABASE=restore_fixture psql -X -Atqc 'select object_key from fixture where id=1')" == canonical ]]
rclone copy "$snapshot/staging" "$root/restore/staging" --metadata
rclone copy "$snapshot/private" "$root/restore/private" --metadata
cmp "$root/source/staging/pending" "$root/restore/staging/pending"
cmp "$root/source/private/canonical" "$root/restore/private/canonical"
echo "Isolated encrypted PostgreSQL $major and object recovery drill passed."
 || true)" ]]
unset FENCE_FIXTURE
BACKUP_QUIESCED=yes bash deploy/backup/snapshot.sh
snapshot="$(rclone lsf encrypted:snapshots --dirs-only)"
[[ -n "$snapshot" && "$snapshot" != *$'\n'* ]]
snapshot="encrypted:snapshots/${snapshot%/}"
rclone copyto "$snapshot/COMPLETE" "$root/COMPLETE"
test -s "$root/COMPLETE"
rclone copy "$snapshot/database" "$root/restore"
(cd "$root/restore" && sha256sum -c database.sha256)
PGDATABASE=restore_fixture pg_restore --dbname=restore_fixture --exit-on-error --no-owner --no-privileges "$root/restore/database.dump"
[[ "$(PGDATABASE=restore_fixture psql -X -Atqc 'select object_key from fixture where id=1')" == canonical ]]
rclone copy "$snapshot/staging" "$root/restore/staging" --metadata
rclone copy "$snapshot/private" "$root/restore/private" --metadata
cmp "$root/source/staging/pending" "$root/restore/staging/pending"
cmp "$root/source/private/canonical" "$root/restore/private/canonical"
echo "Isolated encrypted PostgreSQL $major and object recovery drill passed."

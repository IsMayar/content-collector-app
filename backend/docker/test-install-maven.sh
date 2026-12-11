#!/usr/bin/env bash
# Exercise the actual production script with fake network and extraction commands.
# No real binary or altered digest is ever installed.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/work/.mvn/wrapper"
cp "$root/.mvn/wrapper/maven-wrapper.properties" "$tmp/work/.mvn/wrapper/"
# Override only the install destination inside the disposable test script.
sed "s|/opt/apache-maven|$tmp/installed|g" "$root/docker/install-maven.sh" > "$tmp/install.sh"
export CALLS="$tmp/calls" MODE=fallback
cat > "$tmp/bin/curl" <<'SH'
#!/bin/sh
for arg do
    case "$arg" in https://*) url=$arg;; esac
done
printf '%s\n' "$url" >> "$CALLS"
case "$url" in
    https://repo.maven.apache.org/*) exit 1;;
    https://archive.apache.org/*) exit 0;;
    *) exit 99;;
esac
SH
cat > "$tmp/bin/wget" <<'SH'
#!/bin/sh
exit 1
SH
cat > "$tmp/bin/sha512sum" <<'SH'
#!/bin/sh
cat >/dev/null
printf 'checksum\n' >> "$CALLS"
test "$MODE" != mismatch
SH
cat > "$tmp/bin/tar" <<'SH'
#!/bin/sh
printf 'extract\n' >> "$CALLS"
for arg do dest=$arg; done
mkdir -p "$dest/apache-maven-3.9.16/bin"
printf '#!/bin/sh\nexit 0\n' > "$dest/apache-maven-3.9.16/bin/mvn"
chmod +x "$dest/apache-maven-3.9.16/bin/mvn"
SH
chmod +x "$tmp/bin/"*
export PATH="$tmp/bin:$PATH"
cd "$tmp/work"
sh "$tmp/install.sh"
test -x "$tmp/installed/bin/mvn"
grep -Fxq 'https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3.9.16/apache-maven-3.9.16-bin.tar.gz' "$CALLS"
grep -Fxq 'https://archive.apache.org/dist/maven/maven-3/3.9.16/binaries/apache-maven-3.9.16-bin.tar.gz' "$CALLS"
test "$(tail -n 2 "$CALLS")" = "$(printf 'checksum\nextract')"
rm -rf "$tmp/installed"
: > "$CALLS"
export MODE=mismatch
if sh "$tmp/install.sh"; then
    echo 'Checksum mismatch must fail' >&2
    exit 1
fi
grep -Fxq checksum "$CALLS"
if grep -Fxq extract "$CALLS"; then
    echo 'Extraction must not run after checksum failure' >&2
    exit 1
fi
test ! -e "$tmp/installed"
: > "$CALLS"
sed -i 's/3\.9\.16/3.9.17/g' .mvn/wrapper/maven-wrapper.properties
if sh "$tmp/install.sh"; then
    echo 'Wrapper version drift must fail' >&2
    exit 1
fi
test ! -s "$CALLS"
echo 'Maven bootstrap fallback, integrity and version checks passed.'

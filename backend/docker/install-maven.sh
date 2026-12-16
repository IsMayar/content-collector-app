#!/bin/sh
# Download only the explicitly pinned Apache release. Never bypass TLS or integrity checks.
set -eu
version=3.9.16
archive="apache-maven-${version}-bin.tar.gz"
sha512=831a8591fe20c8243b1dbe7d71e3244f31d1665b0804b2e825e38cbbe5ce0cafb8338851f90780735568773e0a6cd07bbec107cda0b896b008b861075358b6f6
central="https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/${version}"
official="https://archive.apache.org/dist/maven/maven-3/${version}/binaries"
# Keep the container build and the developer wrapper on the same release.
grep -Fxq "distributionUrl=${central}/apache-maven-${version}-bin.zip" .mvn/wrapper/maven-wrapper.properties
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
trap 'exit 1' HUP INT TERM
download() {
    rm -f "$tmp/$archive"
    if command -v curl >/dev/null 2>&1; then
        if curl --fail --show-error --silent --location --proto '=https' --proto-redir '=https' \
            --connect-timeout 10 --max-time 60 --retry 1 --retry-max-time 70 \
            -o "$tmp/$archive" "$1"; then
            return 0
        fi
    fi
    if command -v wget >/dev/null 2>&1; then
        wget --https-only --timeout=25 --tries=2 --no-verbose -O "$tmp/$archive" "$1"
    else
        return 1
    fi
}
if ! download "$central/$archive"; then
    echo "Maven Central download unavailable; trying official Apache archive." >&2
    download "$official/$archive"
fi
# A downloaded but untrusted archive is never extracted or retried from another source.
printf '%s  %s\n' "$sha512" "$tmp/$archive" | sha512sum -c -
tar -xzf "$tmp/$archive" -C "$tmp"
test -x "$tmp/apache-maven-$version/bin/mvn"
install_dir="${MAVEN_INSTALL_DIR:-/opt/apache-maven}"
test ! -e "$install_dir"
mv "$tmp/apache-maven-$version" "$install_dir"
"$install_dir/bin/mvn" --version

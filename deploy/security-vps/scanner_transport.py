#!/usr/bin/python3
"""Candidate forced-command scanner. No shell, arbitrary paths or Docker access."""
import datetime as dt
import fcntl
import os
import re
import signal
import socket
import struct
import sys

SOCKET = "/run/clamav/clamd.ctl"
LOCK = "/run/asanshare-transport/scan.lock"
MAX_BYTES = 100 * 1024 * 1024
MAX_AGE = dt.timedelta(hours=48)


def reply(sock):
    data = bytearray()
    while len(data) <= 1024:
        part = sock.recv(1)
        if not part:
            raise ValueError("incomplete response")
        if part == b"\0":
            return bytes(data)
        data.extend(part)
    raise ValueError("response too large")


def require_fresh(sock, now):
    sock.sendall(b"zVERSION\0")
    version = reply(sock).decode("ascii")
    match = re.fullmatch(r"ClamAV [^/\s]+/[0-9]+/(.+)", version)
    if not match:
        raise ValueError("unknown signature version")
    # Clamd service must run in UTC; enforce this in deployment configuration.
    published = dt.datetime.strptime(match[1], "%a %b %d %H:%M:%S %Y").replace(tzinfo=dt.timezone.utc)
    age = now - published
    if not -dt.timedelta(minutes=5) <= age <= MAX_AGE:
        raise ValueError("signature age outside accepted range")


def stream_scan(sock, source):
    sock.sendall(b"zINSTREAM\0")
    total = 0
    while True:
        block = source.read(8192)
        if not block:
            break
        total += len(block)
        if total > MAX_BYTES:
            raise ValueError("upload exceeds limit")
        sock.sendall(struct.pack(">I", len(block)) + block)
    if not total:
        raise ValueError("empty upload")
    sock.sendall(b"\0\0\0\0")
    result = reply(sock)
    if result == b"stream: OK":
        return 0
    if re.fullmatch(rb"stream: [^\r\n\x00]+ FOUND", result):
        return 1
    raise ValueError("unexpected scan result")


def connect():
    sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
    sock.settimeout(35)
    try:
        sock.connect(SOCKET)
        return sock
    except BaseException:
        sock.close()
        raise


def main():
    command = os.environ.get("SSH_ORIGINAL_COMMAND", "")
    if command == "asanshare-probe-v1":
        print("ASANSHARE_TRANSPORT_OK")
        return 0
    if command != "asanshare-scan-v1":
        print("ACCESS_DENIED", file=sys.stderr)
        return 126

    # Absolute deadline, including client upload and socket reads.
    signal.alarm(110)
    try:
        fd = os.open(LOCK, os.O_RDWR | os.O_NOFOLLOW | os.O_CLOEXEC)
        with os.fdopen(fd, "rb+") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            with connect() as sock:
                require_fresh(sock, dt.datetime.now(dt.timezone.utc))
            with connect() as sock:
                verdict = stream_scan(sock, sys.stdin.buffer)
            print("CLEAN" if verdict == 0 else "INFECTED", flush=True)
            return verdict
    except (OSError, ValueError):
        print("SCAN_UNAVAILABLE", file=sys.stderr)
        return 2
    finally:
        signal.alarm(0)


if __name__ == "__main__":
    sys.exit(main())

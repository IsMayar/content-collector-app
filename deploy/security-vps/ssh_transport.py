#!/usr/bin/python3
"""SSH forced command: no direct ClamAV access, no shell or Docker privileges."""
import os
import signal
import socket
import sys

SOCKET = "/run/asanshare-scan.sock"
MAX_BYTES = 100 * 1024 * 1024


def scan(source):
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as sock:
        sock.settimeout(110)
        sock.connect(SOCKET)
        total = 0
        while block := source.read(8192):
            total += len(block)
            if total > MAX_BYTES:
                raise ValueError("input limit")
            sock.sendall(block)
        if not total:
            raise ValueError("empty input")
        sock.shutdown(socket.SHUT_WR)
        result = bytearray()
        while len(result) <= 64:
            block = sock.recv(65 - len(result))
            if not block:
                break
            result.extend(block)
        if result == b"CLEAN\n":
            print("CLEAN", flush=True)
            return 0
        if result == b"INFECTED\n":
            print("INFECTED", flush=True)
            return 1
        raise ValueError("invalid broker response")


def main():
    command = os.environ.get("SSH_ORIGINAL_COMMAND", "")
    if command == "asanshare-probe-v1":
        print("ASANSHARE_TRANSPORT_OK")
        return 0
    if command != "asanshare-scan-v1":
        print("ACCESS_DENIED", file=sys.stderr)
        return 126
    signal.alarm(115)
    try:
        return scan(sys.stdin.buffer)
    except (OSError, ValueError):
        print("SCAN_UNAVAILABLE", file=sys.stderr)
        return 2
    finally:
        signal.alarm(0)


if __name__ == "__main__":
    sys.exit(main())

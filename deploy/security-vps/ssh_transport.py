#!/usr/bin/python3
"""SSH forced command: no direct ClamAV access, no shell or Docker privileges."""
import os
import signal
import socket
import sys

SOCKET = "/run/asanshare-scan.sock"
IMAGE_SOCKET = "/run/asanshare-image.sock"
IMAGE_MAX_INPUT = 50 * 1024 * 1024
IMAGE_MAX_OUTPUT = 32 * 1024 * 1024 + 128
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


def image(source):
    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as sock:
        sock.settimeout(110)
        sock.connect(IMAGE_SOCKET)
        total = 0
        while block := source.read(8192):
            total += len(block)
            if total > IMAGE_MAX_INPUT:
                raise ValueError("input limit")
            sock.sendall(block)
        if not total:
            raise ValueError("empty input")
        sock.shutdown(socket.SHUT_WR)
        result = bytearray()
        while len(result) <= IMAGE_MAX_OUTPUT:
            block = sock.recv(min(8192, IMAGE_MAX_OUTPUT + 1 - len(result)))
            if not block:
                break
            result.extend(block)
        if not result or len(result) > IMAGE_MAX_OUTPUT:
            raise ValueError("invalid image response")
        sys.stdout.buffer.write(result)
        sys.stdout.buffer.flush()
        return 0


def main():
    command = os.environ.get("SSH_ORIGINAL_COMMAND", "")
    if command == "asanshare-probe-v1":
        print("ASANSHARE_TRANSPORT_OK")
        return 0
    if command not in ("asanshare-scan-v1", "asanshare-image-v1"):
        print("ACCESS_DENIED", file=sys.stderr)
        return 126
    signal.alarm(115)
    try:
        return (scan if command == "asanshare-scan-v1" else image)(sys.stdin.buffer)
    except (OSError, ValueError):
        print("PROCESSING_UNAVAILABLE", file=sys.stderr)
        return 2
    finally:
        signal.alarm(0)


if __name__ == "__main__":
    sys.exit(main())

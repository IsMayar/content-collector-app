"""Unit tests for protocol parsing; not a live ClamAV acceptance test."""
import datetime as dt
import io
import unittest
from unittest.mock import patch

import scanner_transport as transport


class FakeSocket:
    def __init__(self, data):
        self.data = io.BytesIO(data)
        self.sent = bytearray()

    def recv(self, count):
        return self.data.read(count)

    def sendall(self, data):
        self.sent.extend(data)


class TransportTests(unittest.TestCase):
    def test_clean_and_framing(self):
        sock = FakeSocket(b"stream: OK\0")
        self.assertEqual(transport.stream_scan(sock, io.BytesIO(b"abc")), 0)
        self.assertEqual(sock.sent, b"zINSTREAM\0\0\0\0\x03abc\0\0\0\0")

    def test_infected(self):
        self.assertEqual(transport.stream_scan(FakeSocket(b"stream: Eicar-Test-Signature FOUND\0"), io.BytesIO(b"x")), 1)

    def test_invalid_replies(self):
        for data in (b"stream: OK", b"stream: ERROR\0", b"stream: OK extra\0", b"x" * 1025 + b"\0"):
            with self.subTest(data=data[:30]), self.assertRaises(ValueError):
                transport.stream_scan(FakeSocket(data), io.BytesIO(b"x"))

    def test_empty_and_oversized(self):
        with patch.object(transport, "MAX_BYTES", 3):
            for data in (b"", b"abcd"):
                sock = FakeSocket(b"stream: OK\0")
                with self.assertRaises(ValueError):
                    transport.stream_scan(sock, io.BytesIO(data))
                self.assertFalse(sock.sent.endswith(b"\0\0\0\0"))

    def test_version_freshness(self):
        now = dt.datetime(2026, 12, 17, 12, tzinfo=dt.timezone.utc)
        transport.require_fresh(FakeSocket(b"ClamAV 1.5.5/28213/Thu Dec 17 06:00:00 2026\0"), now)
        for data in (b"ClamAV 1.5.5\0", b"ClamAV 1.5.5/28211/Mon Dec 14 06:00:00 2026\0", b"ClamAV 1.5.5/28214/Fri Dec 18 06:00:00 2026\0"):
            with self.assertRaises(ValueError):
                transport.require_fresh(FakeSocket(data), now)


if __name__ == "__main__":
    unittest.main()

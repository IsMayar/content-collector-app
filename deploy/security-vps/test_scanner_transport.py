"""Unit tests for protocol parsing; not a live ClamAV acceptance test."""
import datetime as dt
import io
import os
import signal
import subprocess
import sys
import unittest
from unittest.mock import patch
from pathlib import Path

import scanner_transport as transport
import ssh_transport as ssh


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


class FakeBrokerSocket(FakeSocket):
    """Test the dispatcher contract without an installed service or credentials."""
    def __init__(self, response):
        super().__init__(response)
        self.path = None
        self.timeout = None
        self.shutdown_how = None
        self.closed = False

    def settimeout(self, seconds):
        self.timeout = seconds

    def connect(self, path):
        self.path = path

    def shutdown(self, how):
        self.shutdown_how = how

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.closed = True


class SshDispatcherTests(unittest.TestCase):
    def dispatch(self, command, payload=b"test", reply=b""):
        sock = FakeBrokerSocket(reply)
        stdin = io.TextIOWrapper(io.BytesIO(payload))
        stdout = io.TextIOWrapper(io.BytesIO(), encoding="utf-8")
        stderr = io.StringIO()
        with patch.dict(os.environ, {"SSH_ORIGINAL_COMMAND": command}), \
                patch.object(ssh.socket, "socket", return_value=sock) as factory, \
                patch.object(ssh.sys, "stdin", stdin), \
                patch.object(ssh.sys, "stdout", stdout), \
                patch.object(ssh.sys, "stderr", stderr), \
                patch.object(ssh.signal, "alarm") as alarm:
            result = ssh.main()
            stdout.flush()
            return result, stdout.buffer.getvalue(), stderr.getvalue(), sock, factory, alarm

    def test_probe_and_exact_allowlist(self):
        cases = [("asanshare-probe-v1", 0, b"ASANSHARE_TRANSPORT_OK\n", "")]
        cases += [(cmd, 126, b"", "ACCESS_DENIED\n")
                  for cmd in ("", "id", "asanshare-scan-v1 ",
                              "asanshare-probe-v1; id", "asanshare-image-v1 extra")]
        for command, status, out, err in cases:
            with self.subTest(command=command):
                result = self.dispatch(command)
                self.assertEqual(result[:3], (status, out, err))
                result[4].assert_not_called()
                result[5].assert_not_called()

    def test_scan_relays_only_exact_verdicts(self):
        for reply, status, output in (
            (b"CLEAN\n", 0, b"CLEAN\n"),
            (b"INFECTED\n", 1, b"INFECTED\n"),
            (b"CLEAN", 2, b""),
            (b"CLEAN\nextra", 2, b""),
            (b"x" * 65, 2, b""),
            (b"", 2, b""),
        ):
            with self.subTest(reply=reply):
                rc, out, err, sock, factory, alarm = self.dispatch(
                    "asanshare-scan-v1", b"\0binary\xff", reply)
                self.assertEqual((rc, out, err), (status, output,
                    "PROCESSING_UNAVAILABLE\n" if status == 2 else ""))
                factory.assert_called_once_with(ssh.socket.AF_UNIX, ssh.socket.SOCK_STREAM)
                self.assertEqual(sock.path, ssh.SOCKET)
                self.assertEqual(sock.sent, b"\0binary\xff")
                self.assertEqual(sock.shutdown_how, ssh.socket.SHUT_WR)
                self.assertEqual(sock.timeout, 110)
                self.assertTrue(sock.closed)
                self.assertEqual([call.args for call in alarm.call_args_list], [(115,), (0,)])

    def test_image_relay_is_binary_and_bounded(self):
        with patch.object(ssh, "IMAGE_MAX_OUTPUT", 4):
            for reply, status in ((b"\x89\x00\xff\n", 0), (b"", 2), (b"x" * 5, 2)):
                with self.subTest(reply=reply):
                    rc, out, err, sock, _, alarm = self.dispatch(
                        "asanshare-image-v1", b"\0\xff", reply)
                    self.assertEqual((rc, out, err), (status,
                        reply if status == 0 else b"",
                        "PROCESSING_UNAVAILABLE\n" if status == 2 else ""))
                    self.assertEqual(sock.path, ssh.IMAGE_SOCKET)
                    self.assertEqual(sock.sent, b"\0\xff")
                    self.assertEqual(sock.shutdown_how, ssh.socket.SHUT_WR)
                    self.assertTrue(sock.closed)
                    self.assertEqual([call.args for call in alarm.call_args_list], [(115,), (0,)])

    def test_empty_or_oversized_request_is_rejected(self):
        with patch.object(ssh, "MAX_BYTES", 3), patch.object(ssh, "IMAGE_MAX_INPUT", 3):
            for command in ("asanshare-scan-v1", "asanshare-image-v1"):
                for payload in (b"", b"abcd"):
                    with self.subTest(command=command, payload=payload):
                        rc, out, err, sock, _, alarm = self.dispatch(command, payload)
                        self.assertEqual((rc, out, err), (2, b"", "PROCESSING_UNAVAILABLE\n"))
                        self.assertEqual(sock.sent, b"")
                        self.assertIsNone(sock.shutdown_how)
                        self.assertTrue(sock.closed)
                        self.assertEqual([call.args for call in alarm.call_args_list], [(115,), (0,)])

    def test_unavailable_brokers_fail_closed(self):
        for command in ("asanshare-scan-v1", "asanshare-image-v1"):
            with self.subTest(command=command):
                with patch.dict(os.environ, {"SSH_ORIGINAL_COMMAND": command}), \
                        patch.object(ssh.socket, "socket", side_effect=OSError("unavailable")), \
                        patch.object(ssh.sys, "stdout", io.StringIO()) as output, \
                        patch.object(ssh.sys, "stderr", io.StringIO()) as error, \
                        patch.object(ssh.signal, "alarm"):
                    self.assertEqual(ssh.main(), 2)
                    self.assertEqual(output.getvalue(), "")
                    self.assertEqual(error.getvalue(), "PROCESSING_UNAVAILABLE\n")

    def test_stalled_upload_and_reply_terminate_process(self):
        # Run the actual dispatcher in a child process with an emulated broker.
        # Use a real SIGALRM, shortened to two seconds; test the configured
        # 115-second value separately, without waiting 115 seconds in CI.
        script = """
import signal
import sys
import time
sys.path.insert(0, sys.argv[1])
import ssh_transport as transport

class Broker:
    def __enter__(self): return self
    def __exit__(self, *_): pass
    def settimeout(self, _): pass
    def connect(self, _): pass
    def sendall(self, _): pass
    def shutdown(self, _): pass
    def recv(self, _):
        # Simulate a broker that never replies.
        while True:
            time.sleep(60)

transport.socket.socket = lambda *_: Broker()
alarm = signal.alarm
signal.alarm = lambda seconds: alarm(2 if seconds else 0)
sys.exit(transport.main())
"""
        for command in ("asanshare-scan-v1", "asanshare-image-v1"):
            for stall in ("upload", "reply"):
                with self.subTest(command=command, stall=stall):
                    child = subprocess.Popen(
                        [sys.executable, "-I", "-c", script,
                         str(Path(__file__).resolve().parent)],
                        stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                        stderr=subprocess.PIPE,
                        env=dict(os.environ, SSH_ORIGINAL_COMMAND=command),
                    )
                    try:
                        if stall == "reply":
                            child.stdin.write(b"test")
                            child.stdin.close()
                        # For an upload stall, deliberately leave stdin open.
                        self.assertEqual(child.wait(timeout=8), -signal.SIGALRM)
                        self.assertEqual(child.stdout.read(), b"")
                    finally:
                        if child.poll() is None:
                            child.kill()
                        child.wait(timeout=8)
                        for stream in (child.stdin, child.stdout, child.stderr):
                            stream.close()


if __name__ == "__main__":
    unittest.main()

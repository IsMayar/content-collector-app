import io
import os
import unittest
from unittest.mock import patch

import image_broker as broker


class ImageBrokerTests(unittest.TestCase):
    def test_fixed_command(self):
        args = broker.command("sha256:" + "a" * 64)
        for arg in ("--network", "none", "--read-only", "65534:65534",
                    "--pull=never", "--log-driver", "--cap-drop", "ALL"):
            self.assertIn(arg, args)
        for image in ("latest", "-v /:/host", "sha256:" + "g" * 64):
            with self.assertRaises(ValueError):
                broker.command(image)

    def test_bounded_input(self):
        with patch.object(broker, "MAX_INPUT", 3):
            target = io.BytesIO()
            broker.copy_input(io.BytesIO(b"abc"), target)
            self.assertEqual(target.read(), b"abc")
            for data in (b"", b"abcd"):
                with self.assertRaises(ValueError):
                    broker.copy_input(io.BytesIO(data), io.BytesIO())

    def test_frame(self):
        broker.validate_frame(broker.MAGIC + b"3\n2\nabcde")
        for data in (b"", broker.MAGIC + b"3\n2\nabcd",
                     broker.MAGIC + b"3\n2\nabcdef",
                     broker.MAGIC + b"0\n2\nab",
                     broker.MAGIC + b"999999999\n2\nab"):
            with self.assertRaises(ValueError):
                broker.validate_frame(data)

    @unittest.skipUnless(os.getenv("ASANSHARE_TEST_IMAGE_ID"), "requires isolated Docker worker")
    def test_real_worker(self):
        import struct
        import zlib
        def chunk(kind, data):
            return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
        png = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 640, 480, 8, 2, 0, 0, 0))
               + chunk(b"IDAT", zlib.compress((b"\0" + b"\x28\x64\xb4" * 640) * 480))
               + chunk(b"IEND", b""))
        result = broker.run(io.BytesIO(png), os.environ["ASANSHARE_TEST_IMAGE_ID"])
        stream = io.BytesIO(result)
        self.assertEqual(stream.readline(), broker.MAGIC)
        first, second = int(stream.readline()), int(stream.readline())
        for n, expected in ((first, (640, 480)), (second, (480, 360))):
            image = stream.read(n)
            self.assertEqual(image[:8], b"\x89PNG\r\n\x1a\n")
            self.assertEqual(struct.unpack(">II", image[16:24]), expected)
        with self.assertRaises(ValueError):
            broker.run(io.BytesIO(b"not an image"), os.environ["ASANSHARE_TEST_IMAGE_ID"])


if __name__ == "__main__":
    unittest.main()

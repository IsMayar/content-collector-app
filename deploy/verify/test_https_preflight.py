import unittest
from email.message import Message

from https_preflight import (
    CheckFailure, validate_origin, static_page, private_page, csrf_response, protected_response
)


def headers(**values):
    result = Message()
    for key, value in values.items():
        result[key.replace("_", "-")] = value
    return result


def api_headers(**extra):
    return headers(Content_Type="application/json", Cache_Control="no-store",
                   Strict_Transport_Security="max-age=31536000", **extra)


class PreflightTests(unittest.TestCase):
    def test_origins(self):
        self.assertEqual(validate_origin("https://app.example.com/"), "https://app.example.com")
        for bad in ("http://app.example.com", "https://127.0.0.1", "https://host.test",
                    "https://a:b@app.example.com", "https://app.example.com/api",
                    "https://app.example.com?x=y", "https://app.example.com:8080"):
            with self.subTest(bad=bad), self.assertRaises(CheckFailure):
                validate_origin(bad)

    def test_static(self):
        h = headers(Content_Type="text/html", Strict_Transport_Security="max-age=31536000",
                    X_Content_Type_Options="nosniff", X_Frame_Options="DENY",
                    Referrer_Policy="no-referrer", Content_Security_Policy="frame-ancestors 'none'; object-src 'none'")
        static_page(200, h, b'<div id="root"></div>')
        with self.assertRaises(CheckFailure):
            static_page(302, h, b'<div id="root"></div>')
        del h["Content-Security-Policy"]
        with self.assertRaises(CheckFailure):
            static_page(200, h, b'<div id="root"></div>')

    def test_private_noindex(self):
        h = headers(Content_Type="text/html", Strict_Transport_Security="max-age=31536000",
                    X_Content_Type_Options="nosniff", X_Frame_Options="DENY",
                    Referrer_Policy="no-referrer", Content_Security_Policy="frame-ancestors 'none'",
                    X_Robots_Tag="noindex, nofollow")
        body = b'<meta name="robots" content="noindex, nofollow"><div id="root"></div>'
        private_page(200, h, body)
        with self.assertRaises(CheckFailure):
            private_page(200, h, b'<div id="root"></div>')
        with self.assertRaises(CheckFailure):
            private_page(200, h, body.replace(b"noindex", b"index"))
        with self.assertRaises(CheckFailure):
            private_page(200, h, body + b'<meta name="robots" content="index">')
        del h["X-Robots-Tag"]
        with self.assertRaises(CheckFailure):
            private_page(200, h, body)

    def test_csrf(self):
        h = api_headers(Set_Cookie="JSESSIONID=fixture; Path=/; Secure; HttpOnly; SameSite=Lax")
        csrf_response(200, h, b'{"token":"fixture"}')
        with self.assertRaises(CheckFailure):
            csrf_response(200, h, b'{}')
        for bad in ("JSESSIONID=fixture; HttpOnly; SameSite=Lax",
                    "JSESSIONID=fixture; Secure; HttpOnly; SameSite=Lax; Domain=example.com"):
            with self.assertRaises(CheckFailure):
                csrf_response(200, api_headers(Set_Cookie=bad), b'{"token":"fixture"}')

    def test_anonymous_denial(self):
        protected_response(401, api_headers(), b'{}')
        with self.assertRaises(CheckFailure):
            protected_response(200, api_headers(), b'{}')
        with self.assertRaises(CheckFailure):
            protected_response(401, api_headers(CF_Cache_Status="HIT"), b'{}')
        with self.assertRaises(CheckFailure):
            protected_response(401, api_headers(Age="10"), b'{}')
        h = api_headers()
        h.replace_header("Cache-Control", "public, max-age=60")
        with self.assertRaises(CheckFailure):
            protected_response(401, h, b'{}')


if __name__ == "__main__":
    unittest.main()

#!/usr/bin/env python3
"""Read-only, credential-free checks of a deployed ContentFlow HTTPS origin."""
import argparse
import http.cookiejar
from html.parser import HTMLParser
import json
import re
import ssl
import sys
import urllib.error
import urllib.parse
import urllib.request

MAX_BODY = 2 * 1024 * 1024


class CheckFailure(Exception):
    pass


def require(condition, message):
    if not condition:
        raise CheckFailure(message)


def validate_origin(value):
    u = urllib.parse.urlsplit(value)
    try:
        port = u.port
    except ValueError:
        raise CheckFailure("Invalid origin port") from None
    host = u.hostname or ""
    require(
        u.scheme == "https" and port in (None, 443)
        and u.username is None and u.password is None
        and u.path in ("", "/") and not u.query and not u.fragment
        and re.fullmatch(r"[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+", host)
        and not re.fullmatch(r"[0-9.]+", host)
        and not host.endswith((".local", ".localhost", ".test", ".invalid", ".internal", ".example")),
        "Use an approved public HTTPS origin without credentials, path or query",
    )
    return "https://" + host


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def fetch(opener, origin, path):
    request = urllib.request.Request(
        origin + path, headers={"Accept": "*/*", "Cache-Control": "no-cache"}
    )
    try:
        response = opener.open(request, timeout=20)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        body = response.read(MAX_BODY + 1)
        require(len(body) <= MAX_BODY, "Response exceeded verification size limit")
        return response.code, response.headers, body


def no_store(headers):
    require(
        "no-store" in [v.strip().lower() for v in headers.get("Cache-Control", "").split(",")],
        "API response is missing Cache-Control: no-store",
    )
    require(headers.get("CF-Cache-Status", "").upper() not in ("HIT", "STALE", "UPDATING", "REVALIDATED"),
            "API response appears to be cached at the CDN")
    require(headers.get("Age", "0").strip() == "0", "API response has nonzero cache age")


def hsts(headers):
    value = headers.get("Strict-Transport-Security", "")
    match = re.search(r"(?:^|;)\s*max-age\s*=\s*(\d+)", value, re.I)
    require(match is not None and int(match.group(1)) >= 31536000,
            "Expected HSTS with max-age at least 31536000")


def static_page(status, headers, body):
    require(status == 200 and headers.get_content_type() == "text/html", "SPA route did not return HTML")
    require(b'id="root"' in body or b"id='root'" in body, "SPA root is missing")
    hsts(headers)
    require(headers.get("X-Content-Type-Options", "").lower() == "nosniff", "Missing nosniff")
    require(headers.get("X-Frame-Options", "").upper() == "DENY", "Missing frontend frame denial")
    require(headers.get("Referrer-Policy", "").lower() == "no-referrer", "Missing referrer policy")
    require(re.search(r"(?:^|;)\s*frame-ancestors\s+'none'\s*(?:;|$)",
                      headers.get("Content-Security-Policy", ""), re.I) is not None,
            "Missing frontend CSP frame denial")


class RobotsMeta(HTMLParser):
    def __init__(self):
        super().__init__()
        self.directives = []

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "meta" and (values.get("name") or "").lower() == "robots":
            self.directives.append(set(re.split(r"[,\s]+", (values.get("content") or "").lower().strip())))


def private_page(status, headers, body):
    static_page(status, headers, body)
    parser = RobotsMeta()
    parser.feed(body.decode("utf-8"))
    require(bool(parser.directives) and all("noindex" in d or "none" in d for d in parser.directives),
            "Private or draft route is missing HTML noindex")
    # Require a global noindex directive, not a crawler-specific directive.
    directives = [part.strip().lower() for value in headers.get_all("X-Robots-Tag", [])
                  for part in value.split(",")]
    require("noindex" in directives or "none" in directives,
            "Private or draft route is missing X-Robots-Tag: noindex")


def csrf_response(status, headers, body):
    require(status == 200 and headers.get_content_type() == "application/json",
            "CSRF endpoint did not return JSON")
    no_store(headers)
    hsts(headers)
    try:
        data = json.loads(body)
    except (ValueError, UnicodeError):
        raise CheckFailure("Invalid CSRF JSON") from None
    require(isinstance(data, dict) and isinstance(data.get("token"), str) and bool(data["token"]),
            "CSRF token missing")
    cookies = headers.get_all("Set-Cookie", [])
    session = [c for c in cookies if c.split("=", 1)[0].strip().upper() == "JSESSIONID"]
    require(len(session) == 1, "Expected one new CSRF session cookie")
    attrs = {x.strip().lower() for x in session[0].split(";")[1:]}
    require({"secure", "httponly", "samesite=lax"} <= attrs, "Unsafe CSRF session cookie")
    require(not any(x.startswith("domain=") for x in attrs), "Session cookie is not host-only")


def protected_response(status, headers, body):
    require(status in (401, 403), "Anonymous identity request was not denied")
    require(headers.get_content_type() in ("application/json", "application/problem+json"),
            "Protected API returned non-JSON content")
    no_store(headers)
    hsts(headers)


def run(origin):
    opener = urllib.request.build_opener(
        urllib.request.ProxyHandler({}), NoRedirect(),
        urllib.request.HTTPSHandler(context=ssl.create_default_context()),
        urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()),
    )
    for path in ("/", "/pricing"):
        static_page(*fetch(opener, origin, path))
        print("PASS static route " + path)
    for path in ("/sign-in", "/app/onboarding", "/privacy", "/terms"):
        private_page(*fetch(opener, origin, path))
        print("PASS noindex route " + path)
    csrf_response(*fetch(opener, origin, "/api/v1/auth/csrf"))
    print("PASS same-origin CSRF and cookie policy")
    protected_response(*fetch(opener, origin, "/api/v1/me"))
    print("PASS anonymous access denial and API cache policy")
    print("PASS read-only HTTPS preflight; authenticated/provider tests still required")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("origin", help="Approved HTTPS origin")
    args = parser.parse_args()
    try:
        run(validate_origin(args.origin))
    except CheckFailure as error:
        print("FAIL: " + str(error), file=sys.stderr)
        return 1
    except (OSError, ValueError, UnicodeError):
        print("FAIL: HTTPS connection or response parsing failed", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

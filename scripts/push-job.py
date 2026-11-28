#!/usr/bin/env python3
"""Create one owned job draft through the scoped intake API, never through SQL."""
import argparse
import ipaddress
import json
import os
from pathlib import Path
import sys
import urllib.error
import urllib.parse
import urllib.request


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def push(path, base_url, token, *, payload=None):
    url = urllib.parse.urlsplit(base_url)
    if url.username or url.password or url.query or url.fragment or url.path not in ("", "/"):
        raise ValueError("Use the app's base URL only, without credentials, query or path.")
    if url.scheme not in ("http", "https") or not url.hostname:
        raise ValueError("Use an http/https URL.")
    if url.scheme == "http":
        try:
            address = ipaddress.ip_address(url.hostname)
            local = address.is_loopback or address in ipaddress.ip_network("192.168.0.0/16") or address in ipaddress.ip_network("10.0.0.0/8") or address in ipaddress.ip_network("172.16.0.0/12")
        except ValueError:
            local = url.hostname == "localhost"
        if not local:
            raise ValueError("Use HTTPS outside the local network.")
    if not token.startswith("hub_jobs_") or len(token) != 73 or not all(c in "0123456789abcdef" for c in token[9:]):
        raise ValueError("Set HUB_JOB_INTAKE_TOKEN to a valid intake key created in your own account.")
    raw = Path(path).read_bytes() if payload is None else json.dumps(payload, ensure_ascii=False).encode("utf-8")
    if len(raw) > 96 * 1024:
        raise ValueError("The job JSON exceeds 96 KiB.")
    data = json.loads(raw)
    if not isinstance(data, dict) or data.get("schemaVersion") != 1 or not isinstance(data.get("application"), dict):
        raise ValueError("Expected schemaVersion: 1 and an application object.")
    request = urllib.request.Request(base_url.rstrip("/") + "/api/job-intake", data=raw,
        headers={"Content-Type": "application/json", "Authorization": "Bearer " + token}, method="POST")
    # Do not send a local intake credential through environment-configured HTTP proxies or redirects.
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    try:
        with opener.open(request, timeout=30) as response:
            return json.loads(response.read(8192))
    except urllib.error.HTTPError as error:
        messages = {400: "JSON rejected; validate it with the app's preview.", 401: "Key invalid, expired or revoked.",
                    409: "The reference already exists with different content; no data was overwritten.",
                    429: "Too many requests; wait before retrying."}
        raise ValueError(messages.get(error.code, f"Server returned HTTP {error.code}; no success was confirmed.")) from None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", help="Job JSON prepared by the CV comparison conversation")
    parser.add_argument("--url", default=os.environ.get("HUB_URL", "http://192.168.100.29:8080"))
    args = parser.parse_args()
    try:
        result = push(args.file, args.url, os.environ.get("HUB_JOB_INTAKE_TOKEN", ""))
        print(json.dumps({"id": result["id"], "duplicate": result.get("duplicate", False)}, ensure_ascii=False))
    except (ValueError, OSError, urllib.error.URLError) as error:
        print(f"Not saved: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())

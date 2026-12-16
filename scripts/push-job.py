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
from datetime import date


class IntakeError(ValueError):
    """Only fixed, non-sensitive diagnostics may reach the MCP caller."""
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code


def validate_payload(data):
    if not isinstance(data, dict) or data.get("schemaVersion") != 1 or not isinstance(data.get("application"), dict):
        raise IntakeError("INVALID_SCHEMA", "Expected schemaVersion: 1 and an application object.")
    app = data["application"]
    limits = {"externalId":120, "title":200, "company":200, "url":2000, "location":200,
              "description":40000, "notes":10000, "sourceConversation":2000}
    for field, limit in limits.items():
        value = app.get(field)
        if not isinstance(value, str) or len(value) > limit or "\0" in value:
            raise IntakeError("INVALID_FIELD", f"application.{field} must be text of at most {limit} characters.")
    if any(not app[field].strip() for field in ("externalId", "title", "company")):
        raise IntakeError("REQUIRED_FIELDS", "externalId, title and company must not be empty.")
    if any(ord(c) < 32 or ord(c) == 127 for c in app["externalId"]):
        raise IntakeError("INVALID_EXTERNAL_ID", "externalId cannot contain control characters.")
    for field in ("url", "sourceConversation"):
        value = app[field]
        try:
            target = urllib.parse.urlsplit(value)
            valid = not value or (target.scheme in ("http", "https") and bool(target.hostname) and not target.username and not target.password)
        except ValueError:
            valid = False
        if not valid:
            raise IntakeError("INVALID_LINK", f"application.{field} must be an absolute http/https URL or an empty string, not a conversation title.")
    if app.get("status") not in ("saved", "preparing"):
        raise IntakeError("INVALID_STATUS", "The intake connector only accepts saved or preparing; it cannot record an actual submission.")
    changes = app.get("cvChanges")
    if not isinstance(changes, list) or len(changes) > 60:
        raise IntakeError("INVALID_CV_CHANGES", "cvChanges must be a list with at most 60 items.")
    for change in changes:
        if not isinstance(change, dict) or not isinstance(change.get("applied"), bool):
            raise IntakeError("INVALID_CV_CHANGES", "Every CV change requires applied: true or false.")
        for field, limit in (("section",200), ("before",3000), ("after",3000), ("reason",2000)):
            value = change.get(field)
            if not isinstance(value, str) or len(value)>limit or "\0" in value:
                raise IntakeError("INVALID_CV_CHANGES", f"cvChanges.{field} must be text of at most {limit} characters.")
    if app.get("followUpOn") is not None:
        try:
            date.fromisoformat(app["followUpOn"])
        except (ValueError, TypeError):
            raise IntakeError("INVALID_DATE", "followUpOn must be null or an ISO date (YYYY-MM-DD).") from None


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def push(path, base_url, token, *, payload=None):
    url = urllib.parse.urlsplit(base_url)
    if url.username or url.password or url.query or url.fragment or url.path not in ("", "/"):
        raise IntakeError("CONFIG_URL", "Use the app's base URL only, without credentials, query or path.")
    if url.scheme not in ("http", "https") or not url.hostname:
        raise IntakeError("CONFIG_URL", "Use an http/https URL.")
    if url.scheme == "http":
        try:
            address = ipaddress.ip_address(url.hostname)
            local = address.is_loopback or address in ipaddress.ip_network("192.168.0.0/16") or address in ipaddress.ip_network("10.0.0.0/8") or address in ipaddress.ip_network("172.16.0.0/12")
        except ValueError:
            local = url.hostname == "localhost"
        if not local:
            raise IntakeError("CONFIG_URL", "Use HTTPS outside the local network.")
    if not token.startswith("hub_jobs_") or len(token) != 73 or not all(c in "0123456789abcdef" for c in token[9:]):
        raise IntakeError("CONFIG_KEY", "The connector did not receive a valid HUB_JOB_INTAKE_TOKEN. Reconnect it using the existing configured intake key.")
    raw = Path(path).read_bytes() if payload is None else json.dumps(payload, ensure_ascii=False).encode("utf-8")
    if len(raw) > 96 * 1024:
        raise IntakeError("SIZE_LIMIT", "The job JSON exceeds 96 KiB.")
    try:
        data = json.loads(raw)
    except (ValueError, UnicodeDecodeError):
        raise IntakeError("INVALID_JSON", "The file must contain valid UTF-8 JSON without HTML entities or Markdown escaping.") from None
    validate_payload(data)
    request = urllib.request.Request(base_url.rstrip("/") + "/api/job-intake", data=raw,
        headers={"Content-Type": "application/json", "Authorization": "Bearer " + token}, method="POST")
    # Do not send a local intake credential through environment-configured HTTP proxies or redirects.
    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())
    try:
        with opener.open(request, timeout=30) as response:
            return json.loads(response.read(8192))
    except urllib.error.HTTPError as error:
        known = {"jobs.invalidLink":"INVALID_LINK", "jobs.invalidSchema":"INVALID_SCHEMA", "jobs.invalidChanges":"INVALID_CV_CHANGES",
                 "jobs.invalidDetails":"INVALID_DETAILS", "jobs.tooLarge":"SIZE_LIMIT", "jobs.invalidExternalId":"INVALID_EXTERNAL_ID",
                 "jobs.requiredTitleCompany":"REQUIRED_FIELDS", "jobs.recordSubmissionFirst":"INVALID_STATUS"}
        reason = None
        if error.code == 400:
            try:
                reason = known.get(json.loads(error.read(2048)).get("detail"))
            except (ValueError, TypeError, AttributeError):
                pass
        messages = {400:(reason or "VALIDATION", "JSON rejected by the server; validate the fields or use the app's import preview."),
                    401:("AUTHENTICATION", "Key invalid, expired or revoked."),
                    409:("DUPLICATE", "The reference already exists with different content; no data was overwritten. Do not change externalId to bypass this conflict."),
                    429:("RATE_LIMIT", "Too many requests; wait before retrying.")}
        code, message = messages.get(error.code, ("SERVER", "The server returned an error; no success was confirmed."))
        raise IntakeError(f"HTTP_{error.code}/{code}", message) from None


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

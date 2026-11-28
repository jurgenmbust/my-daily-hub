#!/usr/bin/env python3
"""Local stdio MCP adapter. It exposes only create_job_application, using a scoped token."""
import importlib.util
import json
import os
from pathlib import Path
import sys
import urllib.error

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("push_job", ROOT / "scripts/push-job.py")
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)
schema = json.loads((ROOT / "docs/job-intake.openapi.json").read_text(encoding="utf-8"))
input_schema = schema["paths"]["/api/job-intake"]["post"]["requestBody"]["content"]["application/json"]["schema"]
protocols = {"2024-11-05", "2025-03-26", "2025-06-18", "2025-11-25"}


def handle(message):
    method = message.get("method")
    if method == "initialize":
        requested = message.get("params", {}).get("protocolVersion")
        return {"protocolVersion": requested if requested in protocols else "2025-11-25", "capabilities": {"tools": {}},
            "serverInfo": {"name": "my-daily-hub-job-intake", "version": "1.0.0"}}
    if method == "ping":
        return {}
    if method == "tools/list":
        return {"tools": [{"name": "create_job_application", "description": "Save one job draft and CV recommendations to the configured key owner's My Daily Hub account. Only call when the user explicitly asks to save this job. Never infer an actual submission. Use a stable externalId for retries. Cannot read CVs or records, edit/delete jobs, select users, or run SQL.",
            "inputSchema": input_schema, "annotations": {"readOnlyHint": False, "destructiveHint": False, "idempotentHint": True, "openWorldHint": False}}]}
    if method == "tools/call":
        params = message.get("params", {})
        if params.get("name") != "create_job_application":
            raise ValueError("Unknown tool")
        try:
            result = bridge.push(None, os.environ.get("HUB_URL", "http://192.168.100.29:8080"),
                os.environ.get("HUB_JOB_INTAKE_TOKEN", ""), payload=params.get("arguments"))
            return {"content": [{"type": "text", "text": json.dumps(result)}], "isError": False}
        except (ValueError, OSError, urllib.error.URLError):
            # Do not echo credentials, payloads or remote responses into model context/logs.
            return {"content": [{"type": "text", "text": "Not saved. Check the configured server/key and validate this JSON in the app. Do not report success or generate a different externalId to bypass a conflict."}], "isError": True}
    raise ValueError("Unknown method")


def main():
    while True:
        line = sys.stdin.buffer.readline(200001)
        if not line:
            return
        if len(line) > 200000:
            return  # bounded framing; never attempt to process the rest as a new request
        try:
            message = json.loads(line)
            if not isinstance(message, dict) or message.get("jsonrpc") != "2.0":
                raise ValueError("Invalid request")
            if "id" not in message:  # initialized/cancelled notifications need no reply
                continue
            try:
                result = {"jsonrpc": "2.0", "id": message["id"], "result": handle(message)}
            except (ValueError, TypeError, KeyError):
                result = {"jsonrpc": "2.0", "id": message["id"], "error": {"code": -32601, "message": "Unsupported method or invalid parameters"}}
        except (ValueError, UnicodeDecodeError):
            result = {"jsonrpc": "2.0", "id": None, "error": {"code": -32700, "message": "Invalid JSON-RPC"}}
        sys.stdout.write(json.dumps(result, ensure_ascii=True) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    sys.exit(main())

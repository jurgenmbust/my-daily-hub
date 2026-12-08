#!/usr/bin/env python3
"""Local stdio MCP adapter. It exposes only create_job_application, using a scoped token."""
import importlib.util
import json
import os
from pathlib import Path
import sys
import urllib.error
import tomllib

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("push_job", ROOT / "scripts/push-job.py")
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)
schema = json.loads((ROOT / "docs/job-intake.openapi.json").read_text(encoding="utf-8"))
input_schema = schema["paths"]["/api/job-intake"]["post"]["requestBody"]["content"]["application/json"]["schema"]
protocols = {"2024-11-05", "2025-03-26", "2025-06-18", "2025-11-25"}


def platform_home():
    """Resolve the logged-in OS user's profile even in a stripped desktop environment."""
    if os.name == "nt":
        import ctypes
        buffer = ctypes.create_unicode_buffer(32768)
        # CSIDL_PROFILE, queried from Windows for the current user; never a guessed username.
        result = ctypes.windll.shell32.SHGetFolderPathW(None, 0x0028, None, 0, buffer)
        if result != 0 or not buffer.value:
            raise OSError("Cannot resolve the current user's profile.")
        return Path(buffer.value)
    import pwd
    return Path(pwd.getpwuid(os.getuid()).pw_dir)


def profile_home():
    try:
        return Path.home()
    except RuntimeError:
        return platform_home()


def settings(environ=None, config_path=None):
    """Some desktop chat launches omit configured MCP env. Use only this exact local server entry.

    Explicit environment values, even empty ones, always take precedence. Never print or persist a key.
    Missing/changed entries fail closed rather than borrowing another connector's credentials.
    """
    env = os.environ if environ is None else environ
    saved = {}
    if "HUB_URL" not in env or "HUB_JOB_INTAKE_TOKEN" not in env:
        try:
            path = config_path or profile_home() / ".codex/config.toml"
            with Path(path).open("rb") as stream:
                entry = tomllib.load(stream).get("mcp_servers", {}).get("my-daily-hub-jobs", {})
            if isinstance(entry,dict) and isinstance(entry.get("args"),list) and any(isinstance(arg,str) and Path(arg).is_absolute() and Path(arg).resolve() == Path(__file__).resolve() for arg in entry["args"]):
                values = entry.get("env", {})
                saved = values if isinstance(values,dict) else {}
        except (OSError, ValueError, TypeError, RuntimeError, KeyError):
            pass
    return (env.get("HUB_URL", saved.get("HUB_URL", "http://192.168.100.29:8080")),
            env.get("HUB_JOB_INTAKE_TOKEN", saved.get("HUB_JOB_INTAKE_TOKEN", "")))


def handle(message):
    method = message.get("method")
    if method == "initialize":
        requested = message.get("params", {}).get("protocolVersion")
        return {"protocolVersion": requested if requested in protocols else "2025-11-25", "capabilities": {"tools": {}},
            "serverInfo": {"name": "my-daily-hub-job-intake", "version": "1.1.1"}}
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
            base_url, token = settings()
            result = bridge.push(None, base_url, token, payload=params.get("arguments"))
            return {"content": [{"type": "text", "text": json.dumps(result)}], "isError": False}
        except bridge.IntakeError as error:
            return {"content": [{"type": "text", "text": f"Not saved [{error.code}]. {error} No success was confirmed; keep the same externalId."}], "isError": True}
        except (TimeoutError, urllib.error.URLError):
            return {"content": [{"type": "text", "text": "Not saved [CONNECTION]. Cannot reach the configured home server from this connector process. No success was confirmed; keep the same externalId."}], "isError": True}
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

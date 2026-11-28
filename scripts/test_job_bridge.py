"""No production calls: local MCP framing/authentication and redirect protection."""
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import unittest

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("push_job", ROOT / "scripts/push-job.py")
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)


class BridgeTests(unittest.TestCase):
    def test_stdio_exposes_one_create_only_tool_and_never_claims_success_without_a_key(self):
        messages = [
            {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"protocolVersion": "2025-06-18"}},
            {"jsonrpc": "2.0", "method": "notifications/initialized"},
            {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
            {"jsonrpc": "2.0", "id": 3, "method": "tools/call", "params": {"name": "create_job_application", "arguments": {"schemaVersion": 1, "application": {}}}},
        ]
        env = dict(os.environ, HUB_JOB_INTAKE_TOKEN="", HUB_URL="http://127.0.0.1:9")
        result = subprocess.run([sys.executable, str(ROOT / "scripts/job-intake-mcp.py")],
            input="\n".join(json.dumps(x) for x in messages) + "\n", text=True, capture_output=True, env=env, timeout=10, check=True)
        rows = [json.loads(x) for x in result.stdout.splitlines()]
        self.assertEqual(3, len(rows))
        self.assertEqual("2025-06-18", rows[0]["result"]["protocolVersion"])
        self.assertEqual(["create_job_application"], [x["name"] for x in rows[1]["result"]["tools"]])
        self.assertTrue(rows[2]["result"]["isError"])
        self.assertIn("Not saved", rows[2]["result"]["content"][0]["text"])

    def test_credentials_are_not_redirected_or_sent_to_public_http(self):
        self.assertIsNone(bridge.NoRedirect().redirect_request(None, None, 302, "", {}, "https://example.com"))
        with self.assertRaisesRegex(ValueError, "HTTPS"):
            bridge.push(None, "http://example.com", "hub_jobs_" + "0" * 64, payload={})
        with self.assertRaisesRegex(ValueError, "base URL"):
            bridge.push(None, "https://example.com/?token=secret", "hub_jobs_" + "0" * 64, payload={})


if __name__ == "__main__":
    unittest.main()

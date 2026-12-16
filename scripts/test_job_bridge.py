"""No production calls: local MCP framing/authentication and redirect protection."""
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import unittest
import tempfile
import io
import urllib.error
from unittest.mock import patch

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("push_job", ROOT / "scripts/push-job.py")
bridge = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bridge)
adapter_spec = importlib.util.spec_from_file_location("adapter", ROOT / "scripts/job-intake-mcp.py")
adapter = importlib.util.module_from_spec(adapter_spec)
adapter_spec.loader.exec_module(adapter)


def valid_payload():
    return {"schemaVersion":1,"application":{"externalId":"test-job","company":"Demo","title":"Engineer","url":"",
        "location":"","description":"Example","status":"preparing","cvChanges":[],"notes":"",
        "sourceConversation":"https://chatgpt.com/c/example","followUpOn":None}}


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
        self.assertIn("CONFIG_KEY", rows[2]["result"]["content"][0]["text"])

    def test_credentials_are_not_redirected_or_sent_to_public_http(self):
        self.assertIsNone(bridge.NoRedirect().redirect_request(None, None, 302, "", {}, "https://example.com"))
        with self.assertRaisesRegex(ValueError, "HTTPS"):
            bridge.push(None, "http://example.com", "hub_jobs_" + "0" * 64, payload={})
        with self.assertRaisesRegex(ValueError, "base URL"):
            bridge.push(None, "https://example.com/?token=secret", "hub_jobs_" + "0" * 64, payload={})

    def test_missing_env_uses_only_the_explicitly_configured_same_adapter(self):
        with tempfile.TemporaryDirectory() as tmp:
            config=Path(tmp)/"config.toml"
            def write(script):
                config.write_text('[mcp_servers.my-daily-hub-jobs]\nargs = '+json.dumps([str(script)])+'\n[mcp_servers.my-daily-hub-jobs.env]\nHUB_URL = "http://192.168.100.29:8080"\nHUB_JOB_INTAKE_TOKEN = "test-only-token"\n',encoding="utf-8")
            write(ROOT/"scripts/job-intake-mcp.py")
            self.assertEqual(("http://192.168.100.29:8080","test-only-token"),adapter.settings({},config))
            self.assertEqual("",adapter.settings({"HUB_JOB_INTAKE_TOKEN":""},config)[1])
            self.assertEqual("explicit",adapter.settings({"HUB_JOB_INTAKE_TOKEN":"explicit"},config)[1])
            write(ROOT/"scripts/another-adapter.py")
            self.assertEqual("",adapter.settings({},config)[1])

    def test_bad_conversation_title_is_rejected_without_network_or_any_write(self):
        data=valid_payload();data["application"]["sourceConversation"]="Comparacion de CV - ATS System"
        with patch.object(bridge.urllib.request,"build_opener") as network:
            with self.assertRaisesRegex(bridge.IntakeError,"sourceConversation"):
                bridge.push(None,"http://127.0.0.1:9","hub_jobs_"+"0"*64,payload=data)
            network.assert_not_called()

    def test_missing_profile_environment_uses_os_profile_without_crashing_transport(self):
        with tempfile.TemporaryDirectory() as tmp:
            home=Path(tmp)
            config=home/".codex/config.toml"
            config.parent.mkdir()
            config.write_text('[mcp_servers.my-daily-hub-jobs]\nargs = '+json.dumps([str(ROOT/"scripts/job-intake-mcp.py")])+'\n[mcp_servers.my-daily-hub-jobs.env]\nHUB_URL = "http://127.0.0.1:9"\nHUB_JOB_INTAKE_TOKEN = "test-only-token"\n',encoding="utf-8")
            with patch.object(adapter.Path,"home",side_effect=RuntimeError("Could not determine home directory.")), patch.object(adapter,"platform_home",return_value=home):
                self.assertEqual(("http://127.0.0.1:9","test-only-token"),adapter.settings({}))
            with patch.object(adapter.Path,"home",side_effect=RuntimeError("missing home")), patch.object(adapter,"platform_home",side_effect=OSError("unavailable")):
                self.assertEqual("",adapter.settings({})[1])

    def test_corrected_schema_and_bounds_are_validated_locally(self):
        data=valid_payload();bridge.validate_payload(data)
        data["application"]["cvChanges"]=[{"section":"Skills","before":"","after":"x"*3001,"reason":"","applied":False}]
        with self.assertRaisesRegex(bridge.IntakeError,"3000"):
            bridge.validate_payload(data)

    def test_http_errors_are_specific_and_never_echo_response_secrets(self):
        for status,detail,expected in [(400,"jobs.invalidLink","HTTP_400/INVALID_LINK"),(401,"private-untrusted-response","HTTP_401/AUTHENTICATION"),(409,"private-untrusted-response","HTTP_409/DUPLICATE")]:
            error=urllib.error.HTTPError("https://example.com",status,"ignored",{},io.BytesIO(json.dumps({"detail":detail,"secret":"never-echo-this"}).encode()))
            with patch.object(bridge.urllib.request,"build_opener") as opener:
                opener.return_value.open.side_effect=error
                with self.assertRaises(bridge.IntakeError) as raised:
                    bridge.push(None,"https://example.com","hub_jobs_"+"0"*64,payload=valid_payload())
                self.assertEqual(expected,raised.exception.code)
                self.assertNotIn("never-echo",str(raised.exception))
                self.assertNotIn("private-untrusted",str(raised.exception))


if __name__ == "__main__":
    unittest.main()

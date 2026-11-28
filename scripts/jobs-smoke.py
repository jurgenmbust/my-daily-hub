"""CI-only PostgreSQL job/submission/key smoke test. No production URL arguments."""
import datetime
import http.cookiejar
import json
from pathlib import Path
import urllib.error
import urllib.request

BASE = "http://127.0.0.1:5087/api"
client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))


def request(path, method="GET", body=None, bearer=None):
    headers = {"Content-Type": "application/json", "X-Hub-Request": "1"}
    if bearer:
        headers["Authorization"] = "Bearer " + bearer
    req = urllib.request.Request(BASE + path, method=method, headers=headers,
        data=None if body is None else json.dumps(body).encode())
    with client.open(req, timeout=15) as response:
        return None if response.status == 204 else json.load(response)


request("/auth/login", "POST", {"username": "fitness-ci", "password": "fitness-ci-test-password-only"})
fitness_before = request("/fitness/plans")
document = json.loads(Path("examples/job-application-v1.json").read_text(encoding="utf-8"))
preview = request("/jobs/import/preview", "POST", document)
assert not preview["duplicate"]
saved = request("/jobs/import", "POST", document)
job_id = saved["id"]
assert request("/jobs/import", "POST", document)["duplicate"]
submission = request(f"/jobs/{job_id}/submissions", "POST", {
    "revision": 0, "submittedOn": str(datetime.date.today() - datetime.timedelta(days=1)),
    "resumeLabel": "CI original CV", "resumeText": "Exact original CV text", "coverLetter": "CI message", "channel": "Test", "notes": "CI only"
})
updated = dict(document["application"], revision=1, status="interview", description="Changed after submission")
request(f"/jobs/{job_id}", "PUT", updated)
detail = request(f"/jobs/{job_id}")
assert detail["submissions"][0]["snapshot"]["description"] == document["application"]["description"]
assert detail["submissions"][0]["resumeText"] == "Exact original CV text"
assert detail["application"]["status"] == "interview"
key = request("/jobs/keys", "POST", {"name": "CI only"})
intake = dict(document, application=dict(document["application"], externalId="ci-intake"))
request("/job-intake", "POST", intake, key["token"])
request("/jobs/keys/" + key["id"], "DELETE")
try:
    request("/job-intake", "POST", intake, key["token"])
    raise AssertionError("Revoked key was accepted")
except urllib.error.HTTPError as error:
    assert error.code == 401
assert request("/jobs")["total"] == 2
assert request("/fitness/plans") == fitness_before
print("PostgreSQL job migration, immutable CV snapshot and scoped/revoked intake key checks passed.")

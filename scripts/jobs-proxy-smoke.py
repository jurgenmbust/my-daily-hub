"""CI only: exercise exact /api/jobs and a CV upload through the real nginx config."""
import base64
import http.cookiejar
import json
import urllib.request

BASE = 'http://127.0.0.1:5088/api'


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()), NoRedirect())


def post(path, body, expected):
    request = urllib.request.Request(BASE + path, data=json.dumps(body).encode(),
        headers={'Content-Type': 'application/json', 'X-Hub-Request': '1'})
    with client.open(request, timeout=15) as response:
        assert response.status == expected
        return json.load(response)


post('/auth/login', {'username': 'fitness-ci', 'password': 'fitness-ci-test-password-only'}, 200)
job = post('/jobs', {'externalId': 'ci-nginx-exact-path', 'title': 'CI proxy', 'company': 'CI only', 'url': '', 'location': '',
    'description': 'Synthetic proxy test', 'status': 'preparing', 'cvChanges': [], 'notes': '', 'sourceConversation': '', 'followUpOn': None}, 201)
submission = post('/jobs/' + job['id'] + '/submissions', {'revision': 0, 'submittedOn': '2026-01-01',
    'resumeLabel': 'Proxy fixture', 'resumeText': '', 'coverLetter': '', 'channel': 'CI', 'notes': '',
    'fileName': 'fixture.pdf', 'fileBase64': base64.b64encode(b'%PDF-1.4\n' + b'x' * 160000).decode()}, 201)
assert submission['hasFile']
with client.open(BASE + '/jobs/' + job['id'] + '/submissions/' + submission['id'] + '/file') as response:
    assert len(response.read()) == 160009
print('nginx exact job POST and >128 KiB CV upload/download passed without redirects.')

"""CI only: PostgreSQL learning persistence, imports and task integration. No real profiles."""
import http.cookiejar,json,urllib.request,datetime
BASE='http://127.0.0.1:5087/api'
client=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def call(path,method='GET',body=None):
    data=None if body is None else json.dumps(body).encode()
    request=urllib.request.Request(BASE+path,data=data,method=method,headers={'Content-Type':'application/json','X-Hub-Request':'1'})
    with client.open(request,timeout=30) as response:return json.load(response)
call('/auth/login','POST',{'username':'fitness-ci','password':'fitness-ci-test-password-only'})
d=call('/learning');assert len(d['content']['areas'])==14
topic=d['content']['areas'][0]['technologies'][0]['modules'][0]['topics'][0]
call('/learning/progress/'+topic['id'],'PUT',dict(revision=0,status='in_progress',knowledge=None,experience='guided_exercise',objectives=[topic['objectives'][0]['id']],resources=[],notes='CI synthetic evidence',evidence=[],interviewReady=False))
config=d['configuration'];config['studyDays']=[0,1,2,3,4,5,6];call('/learning/configuration','PUT',config)
call('/learning/plan','POST',{'from':d['today'],'days':1})
sessions=call('/learning/sessions')['items'];assert sum(s['plannedMinutes'] for s in sessions)==200
assert sum(s['plannedBreakMinutes'] for s in sessions)==40
call('/learning/plan','POST',{'from':d['today'],'days':1});assert len(call('/learning/sessions')['items'])==len(sessions)
backup=call('/learning/export?mode=complete');call('/learning/import/preview','POST',backup)
backup['confirm']=True;call('/learning/import/confirm','POST',backup)
assert len(call('/learning/sessions')['items'])==len(sessions)
assert call('/learning')['progress'][0]['notes']=='CI synthetic evidence'
assert call('/learning')['progress'][0]['knowledge'] is None
print('PostgreSQL learning migration, persistence, planner and backup smoke passed.')
